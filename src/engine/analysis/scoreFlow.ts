// 득점 흐름 (docs/01 M-2): 랠리별 점수 차(홈 − 원정), 타임아웃·교체 위치, 최장 연속득점
import type { MatchEvent, Rally, Side } from '../types';
import { longestRun, type ScoringRun } from './runs';

export interface ScoreFlowPoint {
  /** 0 = 세트 시작(0:0), 그 뒤는 랠리 순번 */
  rally: number;
  score: [number, number];
  diff: number;
  /** 이 랠리를 이긴 팀 (시작점은 null) */
  winner: Side | null;
}

export interface ScoreFlow {
  set: number;
  points: ScoreFlowPoint[];
  /** afterRally = 그 이벤트 앞에 끝난 랠리 수 (x 위치) */
  events: MatchEvent[];
  longestRun: ScoringRun | null;
}

export function scoreFlow(rallies: Rally[], events: MatchEvent[], set: number): ScoreFlow {
  const rs = rallies.filter((r) => r.set === set).sort((a, b) => a.idx - b.idx);
  const points: ScoreFlowPoint[] = [{ rally: 0, score: [0, 0], diff: 0, winner: null }];
  for (const r of rs) {
    points.push({
      rally: r.idx,
      score: r.scoreAfter,
      diff: r.scoreAfter[0] - r.scoreAfter[1],
      winner: r.winner,
    });
  }
  return {
    set,
    points,
    events: events.filter((e) => e.set === set),
    longestRun: longestRun(rs),
  };
}
