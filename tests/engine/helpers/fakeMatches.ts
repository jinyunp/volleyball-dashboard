// 테스트 헬퍼: 픽스처 vsm 하나로 팀·세트를 바꾼 가짜 경기를 만든다 (대회 집계 테스트용)
import { readFileSync } from 'node:fs';
import { buildCompetitionDoc, buildMatchDoc } from '../../../src/engine/build';
import type { CompetitionDoc, MatchDoc } from '../../../src/engine/types';

const FIXTURE = readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8');

export interface FakeSpec {
  id: string;
  home: string;
  away: string;
  date: string;
  /** 원본 세트 번호(1~4)를 이 순서로 쓴다. 예: [2, 3, 2] → 25:16, 25:23, 25:16 */
  sets: number[];
}

/** 팀 코드·이름을 바꾸고 원본 세트를 골라 붙인 경기. 선수 ID 는 `새 팀코드:선수코드` */
export function fakeMatch(spec: FakeSpec): MatchDoc {
  const raw = JSON.parse(FIXTURE);
  for (const [side, code] of [
    ['home', spec.home],
    ['away', spec.away],
  ] as const) {
    raw.team[side].code = code;
    raw.team[side].shortCode = code;
    raw.team[side].name = `Team ${code}`;
  }
  raw.startDate = spec.date;
  const original = raw.scout.sets;
  raw.scout.sets = spec.sets.map((n) => structuredClone(original[n - 1]));
  return buildMatchDoc({
    source: raw,
    fileName: `${spec.id}.vsm`,
    competitionId: 'c_fake',
    matchId: spec.id,
  });
}

/**
 * 가짜 경기 3개:
 *   M1 AAA vs BBB  18:25 25:16 25:23 19:25  → 2:2 미확정
 *   M2 BBB vs CCC  25:16 25:23 25:16        → BBB 3:0
 *   M3 CCC vs AAA  18:25 25:16 25:23 19:25 25:16 → CCC 3:2
 */
export const FAKE_SPECS: FakeSpec[] = [
  { id: 'M1', home: 'AAA', away: 'BBB', date: '2026-10-01T06:00:00.000Z', sets: [1, 2, 3, 4] },
  { id: 'M2', home: 'BBB', away: 'CCC', date: '2026-10-02T06:00:00.000Z', sets: [2, 3, 2] },
  { id: 'M3', home: 'CCC', away: 'AAA', date: '2026-10-03T06:00:00.000Z', sets: [1, 2, 3, 4, 2] },
];

export function fakeCompetition(): { docs: MatchDoc[]; competition: CompetitionDoc } {
  const docs = FAKE_SPECS.map(fakeMatch);
  return { docs, competition: buildCompetitionDoc({ id: 'c_fake', name: 'Fake Cup' }, docs) };
}
