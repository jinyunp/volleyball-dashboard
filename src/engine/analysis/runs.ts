// 런(연속 득점) 분석 (docs/05 §7). 지금은 구간만 — 주 서버·종료 원인 등은 M9.
import type { Rally, Side } from '../types';

export interface ScoringRun {
  set: number;
  team: Side;
  length: number;
  /** 런 시작 전 점수 */
  fromScore: [number, number];
  /** 런 끝난 뒤 점수 */
  toScore: [number, number];
  fromRally: number;
  toRally: number;
}

/** 같은 세트에서 같은 팀이 minLen 랠리 이상 연속으로 이긴 구간 (세트·랠리 순) */
export function scoringRuns(rallies: Rally[], minLen = 3): ScoringRun[] {
  const bySet = new Map<number, Rally[]>();
  for (const r of rallies) bySet.set(r.set, [...(bySet.get(r.set) ?? []), r]);
  const out: ScoringRun[] = [];
  for (const [set, rs] of [...bySet].sort((a, b) => a[0] - b[0])) {
    let i = 0;
    while (i < rs.length) {
      let j = i;
      while (j + 1 < rs.length && rs[j + 1]!.winner === rs[i]!.winner) j++;
      if (j - i + 1 >= minLen) {
        out.push({
          set,
          team: rs[i]!.winner,
          length: j - i + 1,
          fromScore: rs[i]!.scoreBefore,
          toScore: rs[j]!.scoreAfter,
          fromRally: rs[i]!.idx,
          toRally: rs[j]!.idx,
        });
      }
      i = j + 1;
    }
  }
  return out;
}

/** 한 세트의 최장 연속득점 (같은 길이면 먼저 나온 것). 랠리가 없으면 null */
export function longestRun(setRallies: Rally[]): ScoringRun | null {
  let best: ScoringRun | null = null;
  for (const run of scoringRuns(setRallies, 1)) {
    if (!best || run.length > best.length) best = run;
  }
  return best;
}
