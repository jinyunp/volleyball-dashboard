// 여러 경기 → 경기 ID 정리, CompetitionDoc, DataIndex (docs/04 §3~§5)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildCompetitionDoc,
  buildIndex,
  groupTeams,
  buildMatchDoc,
  resolveMatchIds,
  type MatchIdCandidate,
  roundFromFileName,
} from '../../src/engine/build';

const raw = () => JSON.parse(readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8'));
const doc = (mutate?: (r: ReturnType<typeof raw>) => void, id?: string) => {
  const r = raw();
  mutate?.(r);
  return buildMatchDoc({ source: r, fileName: 'x.vsm', competitionId: 'c_a', matchId: id });
};

const cand = (key: string, startDate: string, modifiedTime: string): MatchIdCandidate => ({
  key,
  fileName: `${key}.vsm`,
  baseId: '20261002-OK26-JT26',
  startDate,
  modifiedTime,
});

describe('resolveMatchIds', () => {
  it('같은 날 같은 대진, 시작 시각이 다르면 시작 순서대로 -2, -3', () => {
    const { ids, warnings } = resolveMatchIds([
      cand('43', '2026-10-02T06:30:00Z', '2026-10-09T00:00:00Z'),
      cand('41', '2026-10-02T06:20:00Z', '2026-10-09T00:00:00Z'),
      cand('42', '2026-10-02T06:25:00Z', '2026-10-09T00:00:00Z'),
    ]);
    expect(Object.fromEntries(ids)).toEqual({
      '41': '20261002-OK26-JT26',
      '42': '20261002-OK26-JT26-2',
      '43': '20261002-OK26-JT26-3',
    });
    expect(warnings).toEqual([]);
  });

  it('시작 시각까지 같으면 중복 파일: 최근 수정본만 쓰고 DUPLICATE_MATCH', () => {
    const { ids, warnings } = resolveMatchIds([
      cand('old', '2026-10-02T06:20:00Z', '2026-10-01T00:00:00Z'),
      cand('new', '2026-10-02T06:20:00Z', '2026-10-05T00:00:00Z'),
    ]);
    expect(ids.get('new')).toBe('20261002-OK26-JT26');
    expect(ids.get('old')).toBeNull();
    expect(warnings).toEqual([{ code: 'DUPLICATE_MATCH', detail: { files: 'new.vsm, old.vsm' } }]);
  });
});

describe('buildCompetitionDoc / buildIndex', () => {
  const a = doc(undefined, 'm-a');
  const b = doc((r) => {
    r.startDate = '2026-10-01T06:00:00.000Z';
    r.team.away.code = 'TJ25';
  }, 'm-b');

  it('대회: 경기는 날짜순, 통계만 싣는다 (랠리 없음)', () => {
    const c = buildCompetitionDoc({ id: 'c_a', name: 'Cup' }, [a, b]);
    expect(c.meta.matchIds).toEqual(['m-b', 'm-a']);
    expect(c.meta.dateRange).toEqual(['2026-10-01T06:00:00.000Z', '2026-10-09T06:30:00.000Z']);
    expect(c.matches[1]).toMatchObject({ matchId: 'm-a', home: 'HYUN26', result: 'incomplete' });
    expect(c.matches[1]!.stats.teams.home.sideout.pct).toBe(68.5);
    expect(JSON.stringify(c)).not.toContain('"plays"');
  });

  it('빈 대회는 dateRange null', () => {
    expect(buildCompetitionDoc({ id: 'c_e', name: 'Empty' }, []).meta.dateRange).toBeNull();
  });

  it('인덱스: 약칭이 같으면 같은 팀 (대표 코드 = 최근 경기), 선수는 ID 로 합친다', () => {
    const index = buildIndex({
      generatedAt: '2026-10-21T02:40:00.000Z',
      competitions: [{ competition: { id: 'c_a', name: 'Cup', order: 1 }, matches: [a, b] }],
    });
    expect(index.schemaVersion).toBe(1);
    expect(index.matches.map((m) => m.id)).toEqual(['m-b', 'm-a']);
    // m-b(10-01) 원정 TJ25, m-a(10-09) 원정 TJ — 약칭 TIA 로 묶이고 최근 코드 TJ 가 대표
    expect(index.teams.map((t) => t.code)).toEqual(['HYUN26', 'TJ']);
    const tj = index.teams.find((t) => t.code === 'TJ')!;
    expect(tj.aliases).toEqual(['TJ25']);
    // 선수 ID 는 원래 팀 코드를 쓴다 (TJ:..., TJ25:...)
    expect(new Set(tj.players.map((p) => p.id.split(':')[0]))).toEqual(new Set(['TJ', 'TJ25']));
    expect(index.competitions[0]).toMatchObject({ id: 'c_a', order: 1, matchIds: ['m-b', 'm-a'] });
  });
});

describe('groupTeams (약칭 또는 이름이 같으면 같은 팀)', () => {
  const ref = (code: string, shortCode: string, name: string) => ({ code, shortCode, name });
  it('약칭이 달라도 이름이 같으면 묶는다 (KOREAN AIR: KAL / KOR)', () => {
    const g = groupTeams([
      ref('KAL', 'KAL', 'KOREAN AIR'),
      ref('KAL26', 'KOR', 'Korean  Air '),
      ref('KB', 'KB', 'KB'),
      ref('KB26', 'KB', 'KB'),
    ]);
    expect(g.get('KAL')).toBe(g.get('KAL26'));
    expect(g.get('KB')).toBe(g.get('KB26'));
    expect(g.get('KAL')).not.toBe(g.get('KB'));
  });
  it('약칭·이름이 이어지면 한 팀 (A–B 약칭, B–C 이름)', () => {
    const g = groupTeams([ref('A', 'X', 'Alpha'), ref('B', 'X', 'Beta'), ref('C', 'Y', 'Beta')]);
    expect(new Set([g.get('A'), g.get('B'), g.get('C')]).size).toBe(1);
  });
  it('약칭이 비어 있으면 코드로', () => {
    const g = groupTeams([ref('P', '', 'P1'), ref('Q', '', 'Q1')]);
    expect(g.get('P')).not.toBe(g.get('Q'));
  });
});

describe('assignMatchIds (동기화: 배포된 ID 는 유지)', () => {
  const c = (key: string, start: string, mod: string, currentId?: string) => ({
    key,
    fileName: `${key}.vsm`,
    baseId: '20261002-OK26-JT26',
    startDate: start,
    modifiedTime: mod,
    currentId,
  });

  it('기존 ID 는 유지하고, 새 경기는 비어 있는 번호', async () => {
    const { assignMatchIds } = await import('../../src/engine/build');
    // 기존: 06:25 경기가 -2. 새로 06:20 경기가 들어와도 기존 ID 는 그대로
    const { ids } = assignMatchIds([
      c('old1', '2026-10-02T06:30:00Z', '2026-10-09', '20261002-OK26-JT26'),
      c('old2', '2026-10-02T06:25:00Z', '2026-10-09', '20261002-OK26-JT26-2'),
      c('new', '2026-10-02T06:20:00Z', '2026-10-10'),
    ]);
    expect(Object.fromEntries(ids)).toEqual({
      old1: '20261002-OK26-JT26',
      old2: '20261002-OK26-JT26-2',
      new: '20261002-OK26-JT26-3',
    });
  });

  it('중복(같은 시작 시각): 최근 수정본만, 둘 다 DUPLICATE_MATCH', async () => {
    const { assignMatchIds } = await import('../../src/engine/build');
    const { ids, warnings } = assignMatchIds([
      c('a', '2026-10-02T06:20:00Z', '2026-10-01', '20261002-OK26-JT26'),
      c('b', '2026-10-02T06:20:00Z', '2026-10-05'),
    ]);
    expect(ids.get('b')).toBe('20261002-OK26-JT26');
    expect(ids.get('a')).toBeNull();
    expect(warnings.get('a')?.code).toBe('DUPLICATE_MATCH');
    expect(warnings.get('b')?.code).toBe('DUPLICATE_MATCH');
  });

  it('다른 대진의 ID 는 가져가지 않는다 (경기 정보가 바뀐 파일은 새 ID)', async () => {
    const { assignMatchIds } = await import('../../src/engine/build');
    const { ids } = assignMatchIds([
      {
        ...c('x', '2026-10-03T06:00:00Z', '2026-10-09', '20261002-OK26-JT26'),
        baseId: '20261003-OK26-JT26',
      },
    ]);
    expect(ids.get('x')).toBe('20261003-OK26-JT26');
  });
});

describe('roundFromFileName', () => {
  it('파일 이름 앞의 nR_ 를 읽는다', () => {
    expect(roundFromFileName('1R_01_KEPO vs HYUNDAI.vsm')).toBe(1);
    expect(roundFromFileName('12r-03 KB vs OK.vsm')).toBe(12);
    expect(roundFromFileName('2R 05_SAMSUNG vs WOORI.vsm')).toBe(2);
    expect(roundFromFileName('46_HYUNDAI_vs_TIANJIN.vsm')).toBeNull();
    // 포스트시즌: 준플레이오프 · 플레이오프 · 챔프전
    expect(roundFromFileName('SPO_01_KEPCO vs WOORI.vsm')).toBe('SPO');
    expect(roundFromFileName('PO_02_KEPCO vs WOORI.vsm')).toBe('PO');
    expect(roundFromFileName('CH_03_KEPCO vs WOORI.vsm')).toBe('CH');
    expect(roundFromFileName('ch_01_KB vs OK.vsm')).toBe('CH');
    expect(roundFromFileName('POINT_01_KB vs OK.vsm')).toBeNull();
    expect(roundFromFileName('CHAMP_01_KB vs OK.vsm')).toBeNull();
    expect(roundFromFileName('51_HYUNDAI vs HANYANG UNIV..vsm')).toBeNull();
  });
});
