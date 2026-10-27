// raw vsm → MatchDoc, 여러 MatchDoc → CompetitionDoc / DataIndex (docs/04 §3, §4)
import { addProfiles, inferPosition } from '../config/positions';
import { kstDate } from './dates';
import { normalize } from './normalize';
import { parseVsm } from './parse';
import { matchSummary } from './stats/pointSources';
import { computeStats } from './stats/computeStats';
import { playProfiles } from './stats/profile';
import type {
  CompetitionDoc,
  CompetitionMeta,
  DataIndex,
  DataWarning,
  MatchDoc,
  MatchRecord,
  MatchMeta,
  PlayerMeta,
  PostseasonRound,
  Round,
  TeamMeta,
  TeamRef,
} from './types';

/**
 * 파일 이름 앞의 라운드. 없으면 null
 *   `1R_01_KEPCO vs WOORI.vsm` → 1 … `6R_…` → 6
 *   `SPO_01_…` → 'SPO' (준플레이오프), `PO_01_…` → 'PO' (플레이오프), `CH_01_…` → 'CH' (챔프전)
 */
export function roundFromFileName(fileName: string): Round | null {
  const m = /^\s*(?:(\d+)\s*R|(SPO|PO|CH))(?=[_\s-])/i.exec(fileName);
  if (!m) return null;
  return m[1] ? Number(m[1]) : (m[2]!.toUpperCase() as PostseasonRound);
}

/** `${yyyymmdd(KST)}-${홈코드}-${원정코드}`. 같은 날 중복 번호(-2, -3)는 buildIndex 에서 붙인다 */
export function makeMatchId(startDate: string, homeCode: string, awayCode: string): string {
  return `${kstDate(startDate)}-${homeCode}-${awayCode}`;
}

/** 세트 스코어 → 세트 승수와 결과. 어느 팀도 3세트를 이기지 못하면 incomplete */
export function matchResult(setScores: [number, number][]): {
  setsWon: [number, number];
  result: MatchMeta['result'];
} {
  const hw = setScores.filter(([h, a]) => h > a).length;
  const aw = setScores.filter(([h, a]) => a > h).length;
  const result = hw >= 3 ? 'home' : aw >= 3 ? 'away' : 'incomplete';
  return { setsWon: [hw, aw], result };
}

export interface BuildMatchInput {
  /** vsm 텍스트 또는 JSON.parse 한 값 */
  source: string | unknown;
  fileName: string;
  competitionId: string;
  /** 중복 번호가 붙은 ID 등, 정해진 ID 를 쓸 때 */
  matchId?: string;
}

export function buildMatchDoc(input: BuildMatchInput): MatchDoc {
  const { vsm, warnings: parseWarnings } = parseVsm(input.source);
  const n = normalize(vsm);

  const setScores = n.sets.map((s) => s.score);
  const { setsWon, result } = matchResult(setScores);
  const warnings: DataWarning[] = [...parseWarnings];
  if (result === 'incomplete') {
    warnings.push({ code: 'MATCH_INCOMPLETE', detail: { sets: setScores.length, setsWon } });
  }
  warnings.push(...n.warnings);

  // 명단에 이 경기 플레이 요약을 붙이고 포지션 판별 (index 에서 대회 전체로 다시 판별한다)
  for (const s of ['home', 'away'] as const) {
    const prof = playProfiles(n.rallies, s);
    n.rosters[s] = n.rosters[s].map((p) => {
      const profile = prof.get(p.shirtNumber);
      const { position, basis } = inferPosition(profile, p.isLibero, p.positionCode);
      return { ...p, position, positionBasis: basis, ...(profile && { profile }) };
    });
  }

  const stats = computeStats({
    rallies: n.rallies,
    setsPlayed: n.sets.length,
    teamCodes: { home: n.teams.home.code, away: n.teams.away.code },
    rosters: n.rosters,
  });
  const ref = (s: 'home' | 'away') => ({
    code: n.teams[s].code,
    shortCode: n.teams[s].shortCode,
    name: n.teams[s].name,
  });

  return {
    schemaVersion: 1,
    meta: {
      id: input.matchId ?? makeMatchId(vsm.startDate, n.teams.home.code, n.teams.away.code),
      competitionId: input.competitionId,
      fileName: input.fileName,
      round: roundFromFileName(input.fileName),
      date: vsm.startDate,
      home: ref('home'),
      away: ref('away'),
      setScores,
      setsWon,
      result,
      summary: matchSummary(
        { home: stats.teams.home.pointSources, away: stats.teams.away.pointSources },
        stats.teams,
      ),
      warnings,
    },
    dictionaries: n.dictionaries,
    rosters: n.rosters,
    sets: n.sets,
    rallies: n.rallies,
    events: n.events,
    stats,
  };
}

/* ------------------------------------------------------------------ 경기 ID 정리 */

export interface MatchIdCandidate {
  /** 파일을 가리키는 키 (Drive fileId, 로컬 경로 등) */
  key: string;
  fileName: string;
  /** makeMatchId 결과 */
  baseId: string;
  startDate: string;
  modifiedTime: string;
}

/**
 * 같은 baseId 를 가진 파일들을 정리한다 (docs/04 §3).
 * - startDate 까지 같으면 같은 경기의 중복 파일 → modifiedTime 최신 하나만 쓰고 DUPLICATE_MATCH
 * - startDate 가 다르면 같은 날 같은 대진의 다른 경기 → 시작 순서대로 baseId, -2, -3 …
 * 반환: key → 최종 ID (중복으로 빠진 파일은 null)
 */
export function resolveMatchIds(candidates: MatchIdCandidate[]): {
  ids: Map<string, string | null>;
  warnings: DataWarning[];
} {
  const ids = new Map<string, string | null>();
  const warnings: DataWarning[] = [];
  const byBase = new Map<string, MatchIdCandidate[]>();
  for (const c of candidates) byBase.set(c.baseId, [...(byBase.get(c.baseId) ?? []), c]);

  for (const [baseId, group] of byBase) {
    const byStart = new Map<string, MatchIdCandidate[]>();
    for (const c of group) byStart.set(c.startDate, [...(byStart.get(c.startDate) ?? []), c]);
    const starts = [...byStart.keys()].sort();
    starts.forEach((start, i) => {
      const files = byStart.get(start)!;
      const [keep, ...drop] = [...files].sort(
        (a, b) => b.modifiedTime.localeCompare(a.modifiedTime) || a.key.localeCompare(b.key),
      );
      ids.set(keep!.key, i === 0 ? baseId : `${baseId}-${i + 1}`);
      for (const d of drop) ids.set(d.key, null);
      if (drop.length) {
        warnings.push({
          code: 'DUPLICATE_MATCH',
          detail: { files: [keep!, ...drop].map((f) => f.fileName).join(', ') },
        });
      }
    });
  }
  return { ids, warnings };
}

/* ------------------------------------------------------------------ 대회·인덱스 */

const byDate = (a: Pick<MatchRecord, 'meta'>, b: Pick<MatchRecord, 'meta'>) =>
  a.meta.date.localeCompare(b.meta.date) || a.meta.id.localeCompare(b.meta.id);

export interface CompetitionInput {
  id: string;
  name: string;
  nameEn?: string;
  order?: number;
  season?: string;
}

export function buildCompetitionMeta(
  c: CompetitionInput,
  matches: Pick<MatchRecord, 'meta'>[],
): CompetitionMeta {
  const sorted = [...matches].sort(byDate);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return {
    id: c.id,
    name: c.name,
    ...(c.nameEn !== undefined && { nameEn: c.nameEn }),
    ...(c.order !== undefined && { order: c.order }),
    ...(c.season !== undefined && { season: c.season }),
    matchIds: sorted.map((m) => m.meta.id),
    dateRange: first && last ? [first.meta.date, last.meta.date] : null,
  };
}

/** 대회 화면용: 경기별 통계 묶음 (MatchDoc 의 랠리는 싣지 않는다) */
export function buildCompetitionDoc(c: CompetitionInput, matches: MatchRecord[]): CompetitionDoc {
  return {
    schemaVersion: 1,
    meta: buildCompetitionMeta(c, matches),
    matches: [...matches].sort(byDate).map((m) => ({
      matchId: m.meta.id,
      date: m.meta.date,
      round: m.meta.round ?? null,
      home: m.meta.home.code,
      away: m.meta.away.code,
      result: m.meta.result,
      setScores: m.meta.setScores,
      stats: m.stats,
    })),
  };
}

/**
 * 같은 팀으로 묶는 키들 (docs/09 Q9): 팀 코드는 시즌마다 규칙 없이 바뀌므로
 * 약칭(shortCode, 비어 있으면 코드) 또는 팀 이름이 같으면 같은 팀이다.
 * (예: KOREAN AIR 가 대회에 따라 약칭 KAL / KOR 로 입력된 경우 이름으로 묶인다)
 */
export function teamGroupKeys(ref: Pick<TeamRef, 'code' | 'shortCode' | 'name'>): string[] {
  const keys = [`s:${(ref.shortCode.trim() || ref.code).toUpperCase()}`];
  const name = ref.name.trim().replace(/\s+/g, ' ').toUpperCase();
  if (name) keys.push(`n:${name}`);
  return keys;
}

/**
 * 팀 코드 → 묶음 ID. 약칭·이름 중 하나라도 겹치면 이어서 한 묶음 (A–B 약칭 같음, B–C 이름 같음 → A·B·C 한 팀)
 */
export function groupTeams(
  refs: Pick<TeamRef, 'code' | 'shortCode' | 'name'>[],
): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let r = k;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    parent.set(k, r);
    return r;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  for (const ref of refs) {
    const keys = [`c:${ref.code}`, ...teamGroupKeys(ref)];
    for (const k of keys) if (!parent.has(k)) parent.set(k, k);
    for (const k of keys.slice(1)) union(keys[0]!, k);
  }
  const out = new Map<string, string>();
  for (const ref of refs) out.set(ref.code, find(`c:${ref.code}`));
  return out;
}

export function buildIndex(input: {
  generatedAt: string;
  /** 통계 없이 메타·명단만 있으면 된다 (동기화 때 바뀌지 않은 경기) */
  competitions: {
    competition: CompetitionInput;
    matches: Pick<MatchRecord, 'meta' | 'rosters'>[];
  }[];
}): DataIndex {
  const all = input.competitions.flatMap((c) => c.matches).sort(byDate);

  // 팀: 약칭 또는 이름으로 묶고 대표 코드·이름은 가장 최근 경기 것. 선수는 ID 로 합친다 (최근 경기 명단이 이긴다)
  const groupOf = groupTeams(all.flatMap((m) => [m.meta.home, m.meta.away]));
  const teams = new Map<string, { meta: TeamMeta; players: Map<string, PlayerMeta> }>();
  const profiles = new Map<string, PlayerMeta['profile']>();
  for (const m of all) {
    for (const s of ['home', 'away'] as const) {
      const ref = m.meta[s];
      const key = groupOf.get(ref.code)!;
      let t = teams.get(key);
      if (!t) {
        t = { meta: { ...ref, aliases: [], players: [] }, players: new Map() };
        teams.set(key, t);
      }
      // 날짜순이므로 마지막 경기의 코드가 대표. 이전 코드는 aliases 로
      if (t.meta.code !== ref.code) {
        t.meta.aliases = [...t.meta.aliases.filter((c) => c !== ref.code), t.meta.code];
        t.meta.code = ref.code;
      }
      t.meta.shortCode = ref.shortCode;
      t.meta.name = ref.name;
      for (const p of m.rosters[s]) {
        t.players.set(p.id, p);
        if (p.profile) {
          const sum = profiles.get(p.id);
          profiles.set(p.id, sum ? addProfiles(sum, p.profile) : p.profile);
        }
      }
    }
  }

  return {
    schemaVersion: 1,
    generatedAt: input.generatedAt,
    competitions: input.competitions.map((c) => buildCompetitionMeta(c.competition, c.matches)),
    matches: all.map((m) => m.meta),
    teams: [...teams.values()]
      .map((t) => ({
        ...t.meta,
        // 포지션: 대회 전체 플레이 기록으로 판별
        players: [...t.players.values()]
          .map((p) => {
            const profile = profiles.get(p.id);
            const { position, basis } = inferPosition(profile, p.isLibero, p.positionCode);
            return { ...p, position, positionBasis: basis, ...(profile && { profile }) };
          })
          .sort((a, b) => a.shirtNumber - b.shirtNumber),
      }))
      .sort((a, b) => a.code.localeCompare(b.code)),
  };
}

/* ------------------------------------------------------------------ 동기화용 경기 ID 배정 */

export interface IdCandidate extends MatchIdCandidate {
  /** 이미 배정된 ID (바뀌지 않은 파일, 또는 같은 경기로 바뀐 파일). 있으면 유지한다 */
  currentId?: string | null;
}

/**
 * 동기화용 경기 ID 배정 (docs/04 §3). 이미 배포된 경기의 ID 는 바꾸지 않는다 (링크가 깨지지 않게).
 * - 같은 baseId·같은 startDate = 중복 파일 → 최근 수정본만 남기고 DUPLICATE_MATCH
 * - currentId 가 baseId 계열이면 유지, 나머지는 시작 순서대로 비어 있는 baseId, -2, -3 …
 */
export function assignMatchIds(candidates: IdCandidate[]): {
  ids: Map<string, string | null>;
  warnings: Map<string, DataWarning>;
} {
  const ids = new Map<string, string | null>();
  const warnings = new Map<string, DataWarning>();
  const byBase = new Map<string, IdCandidate[]>();
  for (const c of candidates) byBase.set(c.baseId, [...(byBase.get(c.baseId) ?? []), c]);

  /** id 가 base 또는 base-숫자 인지 */
  const owns = (base: string, id: string | null | undefined): id is string =>
    !!id && (id === base || (id.startsWith(`${base}-`) && /^\d+$/.test(id.slice(base.length + 1))));

  for (const [base, group] of byBase) {
    // 1. 중복 정리
    const byStart = new Map<string, IdCandidate[]>();
    for (const c of group) byStart.set(c.startDate, [...(byStart.get(c.startDate) ?? []), c]);
    const keep: IdCandidate[] = [];
    for (const files of byStart.values()) {
      const [k, ...drop] = [...files].sort(
        (a, b) => b.modifiedTime.localeCompare(a.modifiedTime) || a.key.localeCompare(b.key),
      );
      keep.push(k!);
      const w: DataWarning = {
        code: 'DUPLICATE_MATCH',
        detail: { files: [k!, ...drop].map((f) => f.fileName).join(', ') },
      };
      for (const d of drop) {
        ids.set(d.key, null);
        warnings.set(d.key, w);
      }
      if (drop.length) warnings.set(k!.key, w);
    }
    // 2. 기존 ID 유지 (같은 ID 를 둘이 주장하면 먼저 시작한 경기)
    keep.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.key.localeCompare(b.key));
    const used = new Set<string>();
    for (const c of keep) {
      if (owns(base, c.currentId) && !used.has(c.currentId)) {
        ids.set(c.key, c.currentId);
        used.add(c.currentId);
      }
    }
    // 3. 새 ID
    for (const c of keep) {
      if (ids.has(c.key)) continue;
      let n = 1;
      while (used.has(n === 1 ? base : `${base}-${n}`)) n++;
      const id = n === 1 ? base : `${base}-${n}`;
      ids.set(c.key, id);
      used.add(id);
    }
  }
  return { ids, warnings };
}
