// M4 경기 화면에 쓰는 엔진 함수
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { longestRun, scoringRuns, type ScoringRun } from '../../src/engine/analysis/runs';
import { scoreFlow } from '../../src/engine/analysis/scoreFlow';
import { buildMatchDoc } from '../../src/engine/build';
import { weakestSideoutRotation } from '../../src/engine/stats/sideout';
import type { Ratio } from '../../src/engine/types';

const doc = buildMatchDoc({
  source: readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8'),
  fileName: 'x.vsm',
  competitionId: 'c',
});
const golden = JSON.parse(readFileSync('tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json', 'utf8'));

describe('런 구간 (docs/05 §7)', () => {
  it('3연속 이상 구간이 기준값 runs 와 같다 (구간 필드)', () => {
    const pick = (r: { [k: string]: unknown } | ScoringRun) => ({
      set: r.set,
      team: r.team,
      length: r.length,
      fromScore: r.fromScore,
      toScore: r.toScore,
      fromRally: r.fromRally,
      toRally: r.toRally,
    });
    expect(scoringRuns(doc.rallies).map(pick)).toEqual(golden.runs.map(pick));
    expect(scoringRuns(doc.rallies)).toHaveLength(13);
  });

  it('세트별 최장 연속득점 = 그 세트 기준값 런 중 최장 (같으면 먼저)', () => {
    for (const set of [1, 2, 3, 4]) {
      const runs = golden.runs.filter((r: { set: number }) => r.set === set);
      const max = Math.max(...runs.map((r: { length: number }) => r.length));
      const first = runs.find((r: { length: number }) => r.length === max);
      const got = longestRun(doc.rallies.filter((r) => r.set === set))!;
      expect([got.length, got.fromRally, got.team]).toEqual([max, first.fromRally, first.team]);
    }
    expect(longestRun([])).toBeNull();
  });
});

describe('scoreFlow', () => {
  const flow = scoreFlow(doc.rallies, doc.events, 1);
  it('0:0 에서 시작해 세트 최종 점수로 끝난다', () => {
    expect(flow.points[0]).toEqual({ rally: 0, score: [0, 0], diff: 0, winner: null });
    const last = flow.points[flow.points.length - 1]!;
    expect(last.score).toEqual([18, 25]);
    expect(last.diff).toBe(-7);
    expect(flow.points).toHaveLength(18 + 25 + 1);
  });
  it('계단: 매 랠리 점수 차가 정확히 1 변한다', () => {
    for (let i = 1; i < flow.points.length; i++) {
      const d = flow.points[i]!.diff - flow.points[i - 1]!.diff;
      expect(d).toBe(flow.points[i]!.winner === 'home' ? 1 : -1);
    }
  });
  it('그 세트 이벤트만 (1세트 첫 타임아웃: 홈, 1:5, 6랠리 뒤)', () => {
    expect(flow.events.every((e) => e.set === 1)).toBe(true);
    const to = flow.events.find((e) => e.type === 'timeout')!;
    expect(to).toMatchObject({ team: 'home', score: [1, 5], afterRally: 6 });
  });
});

describe('weakestSideoutRotation', () => {
  const r = (rotation: number, won: number, n: number) => ({
    rotation,
    sideout: { won, n, pct: n ? (won / n) * 100 : null } as Ratio,
    break: { won: 0, n: 0, pct: null } as Ratio,
  });
  it('사이드아웃% 최저. 시도 5 미만은 후보에서 우선 제외', () => {
    expect(weakestSideoutRotation([r(1, 5, 10), r(2, 0, 2), r(3, 4, 10)])).toBe(3);
    expect(weakestSideoutRotation([r(1, 1, 2), r(2, 0, 3)])).toBe(2);
    expect(weakestSideoutRotation([r(1, 0, 0)])).toBeNull();
  });
  it('픽스처 홈: 기준값 로테이션 중 최저 (P3 60.0%)', () => {
    expect(weakestSideoutRotation(golden.sideoutBreak.home.rotations)).toBe(3);
  });
});
