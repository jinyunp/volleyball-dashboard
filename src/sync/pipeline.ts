// 관리자 동기화 (docs/02 §4): manifest 비교 → 미리보기 → 실행 → 커밋 1개.
// 계산은 src/engine 함수만 쓴다. 네트워크는 drive / github 를 거친다 (둘 다 http 래퍼 사용).
//
// 기존 데이터는 GitHub 브랜치에서 읽는다 (배포 지연 없이 항상 최신 커밋 기준).
// 바뀌지 않은 경기는 다시 받지 않는다: 메타 = index.json, 통계 = 그 대회 CompetitionDoc, 명단 = manifest.
// 라운드는 파일 이름에서 다시 읽는다 (라운드 기능 이전에 반영된 경기도 다시 받지 않고 채운다).
import {
  assignMatchIds,
  buildCompetitionDoc,
  buildIndex,
  buildMatchDoc,
  groupTeams,
  makeMatchId,
  roundFromFileName,
  type CompetitionInput,
  type IdCandidate,
} from '../engine/build';
import type {
  CompetitionDoc,
  DataIndex,
  DataWarning,
  ManifestFile,
  MatchDoc,
  MatchMeta,
  MatchRecord,
  MatchStats,
  SyncManifest,
} from '../engine/types';
import type { Drive, DriveCompetition, DriveFile } from './drive';
import type { CommitResult, FileChange, GitHub } from './github';
import { mapLimit } from './http';

export const DATA_PREFIX = 'public/data/';
export const DOWNLOAD_CONCURRENCY = 4;

export const paths = {
  index: `${DATA_PREFIX}index.json`,
  manifest: `${DATA_PREFIX}manifest.json`,
  match: (id: string) => `${DATA_PREFIX}matches/${id}.json`,
  competition: (id: string) => `${DATA_PREFIX}competitions/${id}.json`,
  /** 전술 시뮬레이션 즐겨찾기 (관리자가 시뮬레이션 화면에서 반영. 데이터 동기화는 건드리지 않는다) */
  simulation: `${DATA_PREFIX}simulation.json`,
  /** 선수·팀 이름표 (관리자 화면 '선수 정보' 카드에서 반영. 데이터 동기화는 건드리지 않는다) */
  names: `${DATA_PREFIX}names.json`,
};

/** Drive 폴더 ID → 대회 ID (docs/04 §3) */
export const competitionIdOf = (folderId: string) => `c_${folderId.slice(0, 10)}`;

export interface SyncDeps {
  drive: Drive;
  github: GitHub;
  rootFolderId: string;
  now?: () => Date;
}

export type FileStatus = 'added' | 'changed' | 'removed' | 'unchanged';

export interface PreviewItem {
  fileId: string;
  name: string;
  folderId: string;
  competitionId: string;
  competitionName: string;
  status: FileStatus;
}

export interface Preview {
  rootFolderId: string;
  rebuild: boolean;
  items: PreviewItem[];
  counts: Record<FileStatus, number>;
  /** 대회 이름·순서가 바뀌었거나, 대회 폴더가 생기고 없어졌거나, 경기 라운드를 다시 읽어야 하는 대회 ID */
  competitionsChanged: string[];
  /** 팀 묶는 규칙(약칭·이름)으로 다시 묶으면 index.json 의 팀이 달라지는지 */
  teamsRegrouped: boolean;
  /** 반영할 것이 있는지 */
  hasChanges: boolean;
  /** 내부: 실행에 쓰는 원본 */
  drive: DriveCompetition[];
  manifest: SyncManifest;
  index: DataIndex | null;
}

export interface FileWarning {
  fileName: string;
  competitionName: string;
  warning: DataWarning;
}

export type Progress =
  | { stage: 'download'; done: number; total: number }
  | { stage: 'compute' }
  | { stage: 'upload'; done: number; total: number }
  | { stage: 'commit' };

export interface SyncResult {
  commit: CommitResult;
  counts: Record<FileStatus, number>;
  failed: number;
  warnings: FileWarning[];
  /** 커밋한 변경 (테스트·화면 표시용) */
  changes: FileChange[];
}

const emptyManifest = (rootFolderId: string): SyncManifest => ({
  schemaVersion: 1,
  rootFolderId,
  files: {},
});

async function readJson<T>(github: GitHub, path: string): Promise<T | null> {
  const text = await github.readFile(path);
  if (text === null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function competitionInput(c: DriveCompetition): CompetitionInput {
  const m = c.meta ?? {};
  return {
    id: competitionIdOf(c.folder.id),
    name: c.folder.name,
    ...(typeof m.nameEn === 'string' && { nameEn: m.nameEn }),
    ...(typeof m.order === 'number' && { order: m.order }),
    ...(typeof m.season === 'string' && { season: m.season }),
  };
}

/** 대회 표시 순서: meta.order → 이름 */
const byOrder = (a: CompetitionInput, b: CompetitionInput) =>
  (a.order ?? Infinity) - (b.order ?? Infinity) || a.name.localeCompare(b.name);

/** 지금 규칙으로 팀을 다시 묶으면 index 의 팀 구성이 달라지는지 (규칙 변경 뒤 경기를 다시 받지 않고 반영) */
export function teamsRegrouped(index: DataIndex | null): boolean {
  if (!index) return false;
  const groupOf = groupTeams(index.matches.flatMap((m) => [m.home, m.away]));
  if (new Set(groupOf.values()).size !== index.teams.length) return true;
  return index.teams.some(
    (t) => new Set([t.code, ...t.aliases].map((c) => groupOf.get(c))).size !== 1,
  );
}

const versionOf = (f: DriveFile) => f.md5Checksum ?? f.modifiedTime;

/* ------------------------------------------------------------------ 1. 미리보기 */

export async function preview(deps: SyncDeps, opts: { rebuild?: boolean } = {}): Promise<Preview> {
  const [manifestRaw, index, drive] = await Promise.all([
    readJson<SyncManifest>(deps.github, paths.manifest),
    readJson<DataIndex>(deps.github, paths.index),
    deps.drive.readCompetitions(deps.rootFolderId),
  ]);
  // 루트 폴더가 바뀌었으면 전부 새로
  const rebuild =
    !!opts.rebuild || (!!manifestRaw && manifestRaw.rootFolderId !== deps.rootFolderId);
  const manifest = manifestRaw ?? emptyManifest(deps.rootFolderId);
  const indexed = new Set(index?.matches.map((m) => m.id));
  const roundById = new Map(index?.matches.map((m) => [m.id, m.round ?? null]));
  // 다시 받지는 않지만 라운드가 파일 이름과 다른 경기의 대회 (라운드 기능 이전 데이터, 해석 규칙 변경)
  const roundsStale = new Set<string>();

  const items: PreviewItem[] = [];
  const seen = new Set<string>();
  for (const c of drive) {
    const cid = competitionIdOf(c.folder.id);
    for (const f of c.files) {
      seen.add(f.id);
      const prev = manifest.files[f.id];
      let status: FileStatus;
      if (!prev) status = 'added';
      else if (
        rebuild ||
        prev.md5Checksum !== versionOf(f) ||
        prev.folderId !== c.folder.id ||
        // 파일 이름이 바뀌면 다시 만든다 (라운드는 파일 이름에서 읽는다)
        prev.name !== f.name ||
        // 다시 만들 수 없는 상태면 다시 받는다 (명단 없음, index 에 없음, 중복으로 빠졌던 파일)
        (prev.matchId && (!prev.rosters || !indexed.has(prev.matchId))) ||
        (!prev.matchId && prev.warnings?.some((w) => w.code === 'DUPLICATE_MATCH'))
      )
        status = 'changed';
      else {
        status = 'unchanged';
        if (prev.matchId && roundById.get(prev.matchId) !== roundFromFileName(f.name))
          roundsStale.add(cid);
      }
      items.push({
        fileId: f.id,
        name: f.name,
        folderId: c.folder.id,
        competitionId: cid,
        competitionName: c.folder.name,
        status,
      });
    }
  }
  for (const [fileId, prev] of Object.entries(manifest.files)) {
    if (seen.has(fileId)) continue;
    const name =
      index?.competitions.find((x) => x.id === competitionIdOf(prev.folderId))?.name ?? '';
    items.push({
      fileId,
      name: prev.name,
      folderId: prev.folderId,
      competitionId: competitionIdOf(prev.folderId),
      competitionName: name,
      status: 'removed',
    });
  }

  // 대회 메타 변경 (이름·영문·순서·시즌) 과 대회 폴더 추가·삭제
  const before = new Map(index?.competitions.map((c) => [c.id, c]));
  const now = drive.map(competitionInput);
  const competitionsChanged = [
    ...roundsStale,
    ...now
      .filter((c) => !roundsStale.has(c.id))
      .filter((c) => {
        const b = before.get(c.id);
        return (
          !b ||
          b.name !== c.name ||
          b.nameEn !== c.nameEn ||
          b.order !== c.order ||
          b.season !== c.season
        );
      })
      .map((c) => c.id),
    ...[...before.keys()].filter((id) => !now.some((c) => c.id === id)),
  ];

  const regrouped = teamsRegrouped(index);
  const counts: Record<FileStatus, number> = { added: 0, changed: 0, removed: 0, unchanged: 0 };
  for (const it of items) counts[it.status]++;
  return {
    rootFolderId: deps.rootFolderId,
    rebuild,
    items,
    counts,
    competitionsChanged,
    teamsRegrouped: regrouped,
    hasChanges:
      rebuild ||
      regrouped ||
      counts.added + counts.changed + counts.removed > 0 ||
      competitionsChanged.length > 0,
    drive,
    manifest,
    index,
  };
}

/* ------------------------------------------------------------------ 2. 실행 */

/** "data: sync 2026-10-21 11:40 KST (+2 ~1 -0)" */
export function commitMessage(
  now: Date,
  counts: Record<FileStatus, number>,
  rebuild: boolean,
): string {
  const kst = new Date(now.getTime() + 9 * 3600_000).toISOString();
  const when = `${kst.slice(0, 10)} ${kst.slice(11, 16)} KST`;
  return `data: ${rebuild ? 'rebuild' : 'sync'} ${when} (+${counts.added} ~${counts.changed} -${counts.removed})`;
}

export async function run(
  deps: SyncDeps,
  pv: Preview,
  onProgress: (p: Progress) => void = () => {},
): Promise<SyncResult> {
  const now = (deps.now ?? (() => new Date()))();
  const manifest = pv.manifest;
  const current = pv.items.filter((i) => i.status !== 'removed');
  const metaById = new Map(pv.index?.matches.map((m) => [m.id, m]));
  const compInputs = pv.drive.map(competitionInput).sort(byOrder);
  const nameOfComp = new Map(compInputs.map((c) => [c.id, c.name]));

  // 다시 만들 대회: 파일이 추가·변경·삭제된 대회, 메타가 바뀐 대회 (전체 다시 만들기면 전부)
  const affected = new Set<string>(pv.competitionsChanged);
  for (const it of pv.items) {
    if (it.status === 'unchanged') continue;
    affected.add(it.competitionId);
    const prev = manifest.files[it.fileId];
    if (prev) affected.add(competitionIdOf(prev.folderId)); // 폴더를 옮긴 파일의 이전 대회
  }
  if (pv.rebuild) for (const c of compInputs) affected.add(c.id);

  // 바뀌지 않은 경기의 통계: 다시 만들 대회의 기존 CompetitionDoc 에서
  const statsById = new Map<string, MatchStats>();
  if (!pv.rebuild) {
    for (const cid of affected) {
      const doc = await readJson<CompetitionDoc>(deps.github, paths.competition(cid));
      for (const m of doc?.matches ?? []) statsById.set(m.matchId, m.stats);
    }
  }

  // 받을 파일: 추가·변경 + 다시 만들 대회 안에서 통계를 못 찾은 경기
  const toFetch = current.filter((it) => {
    if (it.status !== 'unchanged') return true;
    const prev = manifest.files[it.fileId]!;
    return affected.has(it.competitionId) && !!prev.matchId && !statsById.has(prev.matchId);
  });

  // 다운로드·계산 (동시 4개). 실패한 파일은 PARSE_ERROR 로 남기고 계속
  const built = new Map<string, MatchDoc>();
  const fileWarnings = new Map<string, DataWarning[]>();
  onProgress({ stage: 'download', done: 0, total: toFetch.length });
  await mapLimit(
    toFetch,
    DOWNLOAD_CONCURRENCY,
    async (it) => {
      try {
        const text = await deps.drive.download(it.fileId);
        built.set(
          it.fileId,
          buildMatchDoc({ source: text, fileName: it.name, competitionId: it.competitionId }),
        );
      } catch (e) {
        // 엔진 파싱 오류(VsmParseError)와 Drive 오류(HttpError) 모두 메시지에 비밀값이 없다
        fileWarnings.set(it.fileId, [
          { code: 'PARSE_ERROR', detail: { file: it.name, reason: (e as Error).message } },
        ]);
      }
    },
    (done, total) => onProgress({ stage: 'download', done, total }),
  );
  onProgress({ stage: 'compute' });

  // 경기 ID 배정: 이미 배포된 ID 는 유지, 중복 파일은 최근 수정본만
  const driveFile = new Map(pv.drive.flatMap((c) => c.files.map((f) => [f.id, f] as const)));
  const candidates: IdCandidate[] = [];
  const unchangedMeta = new Map<string, MatchMeta>();
  for (const it of current) {
    const prev = manifest.files[it.fileId];
    const doc = built.get(it.fileId);
    const modifiedTime = driveFile.get(it.fileId)?.modifiedTime ?? prev?.modifiedTime ?? '';
    if (doc) {
      candidates.push({
        key: it.fileId,
        fileName: it.name,
        baseId: makeMatchId(doc.meta.date, doc.meta.home.code, doc.meta.away.code),
        startDate: doc.meta.date,
        modifiedTime,
        currentId: prev?.matchId,
      });
    } else if (it.status === 'unchanged' && prev?.matchId) {
      const meta = metaById.get(prev.matchId);
      if (!meta) continue;
      unchangedMeta.set(it.fileId, meta);
      candidates.push({
        key: it.fileId,
        fileName: it.name,
        baseId: makeMatchId(meta.date, meta.home.code, meta.away.code),
        startDate: meta.date,
        modifiedTime,
        currentId: prev.matchId,
      });
    } else if (it.status === 'unchanged' && prev?.warnings) {
      fileWarnings.set(it.fileId, prev.warnings); // 예전에 읽지 못한 파일 (그대로)
    }
  }
  const { ids, warnings: dupWarnings } = assignMatchIds(candidates);
  for (const [k, w] of dupWarnings) fileWarnings.set(k, [...(fileWarnings.get(k) ?? []), w]);

  // 경기 기록
  const records = new Map<string, Pick<MatchRecord, 'meta' | 'rosters'> & { stats?: MatchStats }>();
  const changes: FileChange[] = [];
  for (const it of current) {
    const id = ids.get(it.fileId);
    if (!id) continue;
    const doc = built.get(it.fileId);
    if (doc) {
      doc.meta.id = id;
      records.set(it.fileId, doc);
      changes.push({ path: paths.match(id), content: JSON.stringify(doc) });
    } else {
      const meta = unchangedMeta.get(it.fileId)!;
      const prev = manifest.files[it.fileId]!;
      records.set(it.fileId, {
        meta: { ...meta, id, round: roundFromFileName(it.name) },
        rosters: prev.rosters!,
        stats: statsById.get(meta.id),
      });
    }
  }

  // 없어진 경기 파일 지우기 (삭제·실패·중복으로 빠짐·ID 변경)
  const liveIds = new Set([...records.values()].map((r) => r.meta.id));
  const oldIds = new Set(
    Object.values(manifest.files)
      .map((f) => f.matchId)
      .filter((x): x is string => !!x),
  );
  for (const id of oldIds)
    if (!liveIds.has(id)) changes.push({ path: paths.match(id), content: null });

  // 대회: 다시 만들 대회만 CompetitionDoc, 없어진 대회 폴더는 삭제
  const perComp = compInputs.map((c) => ({
    competition: c,
    matches: current
      .filter((it) => it.competitionId === c.id && records.has(it.fileId))
      .map((it) => records.get(it.fileId)!),
  }));
  for (const pc of perComp) {
    if (!affected.has(pc.competition.id)) continue;
    const full = pc.matches.filter((m): m is MatchRecord => !!m.stats);
    changes.push({
      path: paths.competition(pc.competition.id),
      content: JSON.stringify(buildCompetitionDoc(pc.competition, full)),
    });
  }
  for (const c of pv.index?.competitions ?? []) {
    if (!compInputs.some((x) => x.id === c.id))
      changes.push({ path: paths.competition(c.id), content: null });
  }

  // index, manifest
  const index = buildIndex({ generatedAt: now.toISOString(), competitions: perComp });
  changes.push({ path: paths.index, content: JSON.stringify(index, null, 2) + '\n' });

  const files: Record<string, ManifestFile> = {};
  const warnings: FileWarning[] = [];
  for (const it of current) {
    const f = driveFile.get(it.fileId)!;
    const rec = records.get(it.fileId);
    const w = [...(rec?.meta.warnings ?? []), ...(fileWarnings.get(it.fileId) ?? [])];
    files[it.fileId] = {
      name: it.name,
      folderId: it.folderId,
      md5Checksum: versionOf(f),
      modifiedTime: f.modifiedTime,
      matchId: rec?.meta.id ?? null,
      ...(rec && { rosters: rec.rosters }),
      ...(w.length && { warnings: w }),
    };
    for (const warning of w)
      warnings.push({
        fileName: it.name,
        competitionName: nameOfComp.get(it.competitionId) ?? '',
        warning,
      });
  }
  const newManifest: SyncManifest = {
    schemaVersion: 1,
    rootFolderId: pv.rootFolderId,
    generatedAt: now.toISOString(),
    files,
  };
  changes.push({ path: paths.manifest, content: JSON.stringify(newManifest) });

  // 커밋 1개
  const writes = changes.filter((c) => c.content !== null).length;
  onProgress({ stage: 'upload', done: 0, total: writes });
  const commit = await deps.github.commit(
    changes,
    commitMessage(now, pv.counts, pv.rebuild),
    (done, total) => onProgress({ stage: 'upload', done, total }),
  );
  onProgress({ stage: 'commit' });

  return {
    commit,
    counts: pv.counts,
    failed: [...fileWarnings.values()].filter((ws) => ws.some((w) => w.code === 'PARSE_ERROR'))
      .length,
    warnings,
    changes,
  };
}

/** 현재 배포된 데이터의 파일별 경고 (관리자 화면 첫 표시용) */
export function warningsFromIndex(index: DataIndex | null): FileWarning[] {
  if (!index) return [];
  const comp = new Map(index.competitions.map((c) => [c.id, c.name]));
  return index.matches.flatMap((m) =>
    m.warnings.map((warning) => ({
      fileName: m.fileName,
      competitionName: comp.get(m.competitionId) ?? '',
      warning,
    })),
  );
}
