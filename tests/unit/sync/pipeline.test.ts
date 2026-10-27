// 관리자 동기화 전체 흐름 (docs/02 §4~§6). 네트워크는 가짜 Drive·GitHub.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompetitionDoc, DataIndex, SyncManifest } from '../../../src/engine/types';
import { createDrive } from '../../../src/sync/drive';
import { createGitHub } from '../../../src/sync/github';
import { createHttp, HttpError, redact } from '../../../src/sync/http';
import {
  commitMessage,
  competitionIdOf,
  paths,
  preview,
  run,
  teamsRegrouped,
} from '../../../src/sync/pipeline';
import { FakeDrive, FakeRepo, fakeTransport, vsmText } from './fakeServer';

const GH_TOKEN = 'github_pat_SECRET1234567890abcdef';
const GOOGLE_TOKEN = 'ya29.google-secret-token-xyz';
const ROOT = 'root000000folder';
const F1 = 'F1aaaaaaaaaaaaaa';
const F2 = 'F2bbbbbbbbbbbbbb';
const C1 = competitionIdOf(F1);
const C2 = competitionIdOf(F2);

function setup() {
  const drive = new FakeDrive();
  const repo = new FakeRepo();
  drive.folder(F1, 'Cup A', ROOT);
  drive.folder(F2, 'Cup B', ROOT);
  drive.file('meta1', 'meta.json', F1, JSON.stringify({ nameEn: 'Cup A (EN)', order: 1 }));
  drive.file('readme', 'notes.txt', F1, 'not a match');
  drive.file(
    'a',
    'a.vsm',
    F1,
    vsmText({ home: 'AAA', away: 'BBB', date: '2026-10-01T06:00:00.000Z' }),
  );
  drive.file(
    'b',
    'b.vsm',
    F1,
    vsmText({ home: 'BBB', away: 'CCC', date: '2026-10-02T06:00:00.000Z' }),
  );
  drive.file(
    'c',
    'c.vsm',
    F1,
    vsmText({ home: 'CCC', away: 'AAA', date: '2026-10-03T06:00:00.000Z' }),
  );
  drive.file(
    'd',
    'd.vsm',
    F2,
    vsmText({ home: 'DDD', away: 'EEE', date: '2026-10-04T06:00:00.000Z' }),
  );

  const { transport, log } = fakeTransport(drive, repo);
  const sleeps: number[] = [];
  let googleToken = GOOGLE_TOKEN;
  const tokens = {
    get: vi.fn(async () => googleToken),
    refresh: vi.fn(async () => (googleToken = `${GOOGLE_TOKEN}-2`)),
  };
  const http = createHttp({
    transport,
    sleep: async (ms) => void sleeps.push(ms),
    secrets: () => [GH_TOKEN, googleToken],
  });
  const deps = {
    drive: createDrive(http, tokens),
    github: createGitHub(http, { owner: 'o', repo: 'r', branch: 'main', token: GH_TOKEN }),
    rootFolderId: ROOT,
    now: () => new Date('2026-10-21T02:40:00.000Z'),
  };
  const read = <T>(path: string) => JSON.parse(repo.files.get(path)!) as T;
  return { drive, repo, deps, log, tokens, sleeps, read };
}

describe('pipeline: 추가 1 · 변경 1 · 삭제 1', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(async () => {
    s = setup();
    // 첫 동기화: 4개 모두 추가
    const pv = await preview(s.deps);
    expect(pv.counts).toEqual({ added: 4, changed: 0, removed: 0, unchanged: 0 });
    await run(s.deps, pv);
  });

  it('첫 동기화 결과: 경기 4, 대회 2, index·manifest', () => {
    const index = s.read<DataIndex>(paths.index);
    expect(index.matches.map((m) => m.id)).toEqual([
      '20261001-AAA-BBB',
      '20261002-BBB-CCC',
      '20261003-CCC-AAA',
      '20261004-DDD-EEE',
    ]);
    expect(index.competitions.map((c) => [c.id, c.name, c.nameEn ?? null])).toEqual([
      [C1, 'Cup A', 'Cup A (EN)'],
      [C2, 'Cup B', null],
    ]);
    expect(s.repo.files.has(paths.competition(C1))).toBe(true);
    expect(s.repo.files.has(paths.match('20261004-DDD-EEE'))).toBe(true);
    const manifest = s.read<SyncManifest>(paths.manifest);
    expect(Object.keys(manifest.files).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(manifest.files.a!.rosters?.home.length).toBeGreaterThan(0);
  });

  it('두 번째 동기화: 바뀐 것만 tree 에, 바뀐 대회만 CompetitionDoc', async () => {
    const before = s.read<CompetitionDoc>(paths.competition(C1));
    s.drive.file(
      'e',
      'e.vsm',
      F1,
      vsmText({ home: 'AAA', away: 'CCC', date: '2026-10-05T06:00:00.000Z' }),
    ); // 추가
    s.drive.file(
      'b',
      'b.vsm',
      F1,
      vsmText({ home: 'BBB', away: 'CCC', date: '2026-10-02T06:00:00.000Z', sets: [2, 3, 2] }),
    ); // 변경
    s.drive.items.delete('c'); // 삭제
    s.drive.downloads = [];

    const pv = await preview(s.deps);
    expect(pv.counts).toEqual({ added: 1, changed: 1, removed: 1, unchanged: 2 });
    const res = await run(s.deps, pv);

    // 받은 파일은 추가·변경 2개뿐 (meta.json 제외)
    expect(s.drive.downloads.filter((n) => n.endsWith('.vsm')).sort()).toEqual(['b.vsm', 'e.vsm']);

    const entries = s.repo.lastTreeEntries;
    const byPath = new Map(entries.map((e) => [e.path, e]));
    expect([...byPath.keys()].sort()).toEqual(
      [
        paths.competition(C1),
        paths.index,
        paths.manifest,
        paths.match('20261002-BBB-CCC'),
        paths.match('20261003-CCC-AAA'),
        paths.match('20261005-AAA-CCC'),
      ].sort(),
    );
    expect(byPath.get(paths.match('20261003-CCC-AAA'))!.sha).toBeNull(); // 삭제
    expect(byPath.get(paths.match('20261005-AAA-CCC'))!.sha).not.toBeNull(); // 추가
    expect(entries.every((e) => e.mode === '100644' && e.type === 'blob')).toBe(true);
    // 바뀌지 않은 경기·대회는 tree 에 없다
    expect(byPath.has(paths.match('20261001-AAA-BBB'))).toBe(false);
    expect(byPath.has(paths.competition(C2))).toBe(false);

    // 결과 상태
    const comp = s.read<CompetitionDoc>(paths.competition(C1));
    expect(comp.matches.map((m) => m.matchId)).toEqual([
      '20261001-AAA-BBB',
      '20261002-BBB-CCC',
      '20261005-AAA-CCC',
    ]);
    // 바뀌지 않은 경기 통계는 기존 CompetitionDoc 에서 그대로
    expect(comp.matches[0]!.stats).toEqual(before.matches[0]!.stats);
    // 변경된 경기는 새 세트 구성 (3:0)
    expect(comp.matches[1]!.setScores).toHaveLength(3);
    const index = s.read<DataIndex>(paths.index);
    expect(index.matches.map((m) => m.id)).toEqual([
      '20261001-AAA-BBB',
      '20261002-BBB-CCC',
      '20261004-DDD-EEE',
      '20261005-AAA-CCC',
    ]);
    expect(s.repo.files.has(paths.match('20261003-CCC-AAA'))).toBe(false);
    expect(res.commit.attempts).toBe(1);
    expect(s.repo.commits.get(s.repo.ref)!.message).toBe(
      'data: sync 2026-10-21 11:40 KST (+1 ~1 -1)',
    );
  });

  it('다시 눌러도 바뀐 것이 없으면 hasChanges = false', async () => {
    const pv = await preview(s.deps);
    expect(pv.counts).toEqual({ added: 0, changed: 0, removed: 0, unchanged: 4 });
    expect(pv.hasChanges).toBe(false);
  });

  it('대회 폴더 이름만 바뀌어도 그 대회를 다시 만든다', async () => {
    s.drive.items.get(F2)!.name = 'Cup B renamed';
    const pv = await preview(s.deps);
    expect(pv.hasChanges).toBe(true);
    expect(pv.competitionsChanged).toEqual([C2]);
    await run(s.deps, pv);
    expect(s.read<CompetitionDoc>(paths.competition(C2)).meta.name).toBe('Cup B renamed');
    expect(s.read<CompetitionDoc>(paths.competition(C2)).matches).toHaveLength(1);
  });

  it('라운드가 없던 예전 데이터: 다시 받지 않고 파일 이름으로 라운드를 채운다', async () => {
    s.drive.file(
      'r1',
      '1R_01_AAA vs CCC.vsm',
      F1,
      vsmText({ home: 'AAA', away: 'CCC', date: '2026-10-06T06:00:00.000Z' }),
    );
    s.drive.file(
      'po',
      'PO_01_BBB vs AAA.vsm',
      F1,
      vsmText({ home: 'BBB', away: 'AAA', date: '2026-10-07T06:00:00.000Z' }),
    );
    await run(s.deps, await preview(s.deps));
    // 라운드 기능 이전에 반영된 상태로 되돌린다 (index·CompetitionDoc 에 round 없음)
    const strip = <T extends { matches: { round?: unknown }[] }>(path: string) => {
      const doc = s.read<T>(path);
      for (const m of doc.matches) delete m.round;
      s.repo.files.set(path, JSON.stringify(doc));
    };
    strip<DataIndex>(paths.index);
    strip<CompetitionDoc>(paths.competition(C1));
    s.drive.downloads = [];

    const pv = await preview(s.deps);
    expect(pv.counts).toEqual({ added: 0, changed: 0, removed: 0, unchanged: 6 });
    expect(pv.hasChanges).toBe(true);
    expect(pv.competitionsChanged).toEqual([C1]);
    await run(s.deps, pv);

    expect(s.drive.downloads.filter((n) => n.endsWith('.vsm'))).toEqual([]);
    const rounds = (ms: { matchId?: string; id?: string; round?: unknown }[]) =>
      Object.fromEntries(ms.map((m) => [m.matchId ?? m.id, m.round ?? null]));
    const index = s.read<DataIndex>(paths.index);
    expect(rounds(index.matches)).toMatchObject({
      '20261001-AAA-BBB': null,
      '20261006-AAA-CCC': 1,
      '20261007-BBB-AAA': 'PO',
    });
    expect(rounds(s.read<CompetitionDoc>(paths.competition(C1)).matches)).toMatchObject({
      '20261006-AAA-CCC': 1,
      '20261007-BBB-AAA': 'PO',
    });
    // 한 번 채우면 다음에는 바뀐 것이 없다
    expect((await preview(s.deps)).hasChanges).toBe(false);
  });

  it('팀 묶는 규칙이 바뀌면 (약칭 → 약칭·이름) 다시 받지 않고 index 의 팀만 다시 묶는다', async () => {
    // 예전 규칙으로 묶인 상태 흉내: index 의 팀을 코드마다 따로 (별칭 없음)
    const index = s.read<DataIndex>(paths.index);
    const codes = [...new Set(index.matches.flatMap((m) => [m.home, m.away]))];
    const byCode = new Map(codes.map((r) => [r.code, r]));
    index.teams = [...byCode.values()].map((r) => ({ ...r, aliases: [], players: [] }));
    expect(teamsRegrouped(index)).toBe(true);
    s.repo.files.set(paths.index, JSON.stringify(index));
    s.drive.downloads = [];

    const pv = await preview(s.deps);
    expect(pv.counts.unchanged).toBe(4);
    expect(pv.teamsRegrouped).toBe(true);
    expect(pv.hasChanges).toBe(true);
    await run(s.deps, pv);
    expect(s.drive.downloads.filter((n) => n.endsWith('.vsm'))).toEqual([]);
    const after = s.read<DataIndex>(paths.index);
    expect(teamsRegrouped(after)).toBe(false);
    expect((await preview(s.deps)).hasChanges).toBe(false);
  });

  it('teamsRegrouped: 같은 이름인데 두 팀이면 true, 한 팀(별칭)이면 false', () => {
    const ref = (code: string, shortCode: string) => ({ code, shortCode, name: 'KOREAN AIR' });
    const m = (home: ReturnType<typeof ref>) =>
      ({ home, away: { code: 'X', shortCode: 'X', name: 'X' } }) as DataIndex['matches'][number];
    const team = (code: string, aliases: string[] = []) =>
      ({ code, shortCode: code, name: code, aliases, players: [] }) as DataIndex['teams'][number];
    const base = { schemaVersion: 1 as const, generatedAt: '', competitions: [] };
    const matches = [m(ref('KAL', 'KAL')), m(ref('KAL26', 'KOR'))];
    expect(
      teamsRegrouped({ ...base, matches, teams: [team('KAL'), team('KAL26'), team('X')] }),
    ).toBe(true);
    expect(teamsRegrouped({ ...base, matches, teams: [team('KAL26', ['KAL']), team('X')] })).toBe(
      false,
    );
  });

  it('전체 다시 만들기: 모든 파일을 다시 받는다', async () => {
    s.drive.downloads = [];
    const pv = await preview(s.deps, { rebuild: true });
    expect(pv.counts.changed).toBe(4);
    await run(s.deps, pv);
    expect(s.drive.downloads.filter((n) => n.endsWith('.vsm'))).toHaveLength(4);
    expect(s.repo.commits.get(s.repo.ref)!.message).toMatch(/^data: rebuild /);
  });
});

describe('pipeline: 오류·재시도', () => {
  it('읽지 못한 파일은 PARSE_ERROR 로 남기고 나머지는 반영', async () => {
    const s = setup();
    s.drive.file('x', 'broken.vsm', F2, '{ not json');
    const res = await run(s.deps, await preview(s.deps));
    expect(res.failed).toBe(1);
    expect(
      res.warnings.some((w) => w.fileName === 'broken.vsm' && w.warning.code === 'PARSE_ERROR'),
    ).toBe(true);
    const manifest = s.read<SyncManifest>(paths.manifest);
    expect(manifest.files.x!.matchId).toBeNull();
    expect(s.read<DataIndex>(paths.index).matches).toHaveLength(4);
  });

  it('같은 경기 파일이 둘이면 최근 수정본만, DUPLICATE_MATCH', async () => {
    const s = setup();
    s.drive.file(
      'a2',
      'a copy.vsm',
      F2,
      vsmText({ home: 'AAA', away: 'BBB', date: '2026-10-01T06:00:00.000Z' }),
    );
    const res = await run(s.deps, await preview(s.deps));
    expect(res.warnings.filter((w) => w.warning.code === 'DUPLICATE_MATCH')).toHaveLength(2);
    const manifest = s.read<SyncManifest>(paths.manifest);
    expect(manifest.files.a2!.matchId).toBe('20261001-AAA-BBB'); // 나중에 추가된 파일이 더 최근
    expect(manifest.files.a!.matchId).toBeNull();
  });

  it('Drive 401 → 토큰 다시 받고 1회 재시도, 403 rateLimit → 1s·2s 백오프, 페이지네이션', async () => {
    const s = setup();
    s.drive.unauthorized = 1;
    s.drive.rateLimited = 2;
    const pv = await preview(s.deps);
    expect(s.tokens.refresh).toHaveBeenCalledTimes(1);
    expect(s.sleeps).toEqual([1000, 2000]);
    expect(pv.counts.added).toBe(4); // F1 은 파일 5개 → 페이지 3개
  });

  it('GitHub 422 (다른 커밋이 먼저) → 처음부터 다시, 최대 3회', async () => {
    const s = setup();
    s.repo.conflicts = 1;
    const res = await run(s.deps, await preview(s.deps));
    expect(res.commit.attempts).toBe(2);
    expect(s.read<DataIndex>(paths.index).matches).toHaveLength(4);

    const s2 = setup();
    s2.repo.conflicts = 3;
    await expect(run(s2.deps, await preview(s2.deps))).rejects.toMatchObject({ status: 422 });
  });
});

describe('토큰이 새지 않는다', () => {
  it('토큰은 Authorization 헤더에만, URL·본문·커밋 내용에는 없다', async () => {
    const s = setup();
    await run(s.deps, await preview(s.deps));
    for (const l of s.log) {
      expect(l.url).not.toContain(GH_TOKEN);
      expect(l.url).not.toContain(GOOGLE_TOKEN);
      expect(l.body).not.toContain(GH_TOKEN);
      expect(l.body).not.toContain(GOOGLE_TOKEN);
    }
    expect(
      s.log
        .filter((l) => l.url.includes('api.github.com'))
        .every((l) => l.auth === `Bearer ${GH_TOKEN}`),
    ).toBe(true);
    for (const c of s.repo.files.values()) {
      expect(c).not.toContain(GH_TOKEN);
      expect(c).not.toContain(GOOGLE_TOKEN);
    }
  });

  it('API 가 오류 본문에 토큰을 되돌려줘도 오류 메시지에는 없다', async () => {
    const s = setup();
    s.repo.failBlob = {
      status: 401,
      message: `Bad credentials for ${GH_TOKEN} / Bearer ${GOOGLE_TOKEN}`,
    };
    const err = await run(s.deps, await preview(s.deps)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpError);
    const text = `${(err as Error).message} ${JSON.stringify(err)} ${String(err)}`;
    expect(text).not.toContain(GH_TOKEN);
    expect(text).not.toContain(GOOGLE_TOKEN);
    expect((err as HttpError).status).toBe(401);
  });

  it('redact: 알려진 값과 토큰 형태를 지운다', () => {
    expect(redact(`x ${GH_TOKEN} y`, [])).toBe('x *** y');
    expect(redact('ghp_abcdefghijklmnopqrstuvwxyz0123', [])).toBe('***');
    expect(redact('Authorization: Bearer abc.def', [])).toBe('Authorization: Bearer ***');
    expect(redact('my-secret-value here', ['my-secret-value'])).toBe('*** here');
  });

  it('커밋 메시지 형식 (KST)', () => {
    expect(
      commitMessage(
        new Date('2026-10-21T02:40:00Z'),
        { added: 2, changed: 1, removed: 0, unchanged: 5 },
        false,
      ),
    ).toBe('data: sync 2026-10-21 11:40 KST (+2 ~1 -0)');
  });
});
