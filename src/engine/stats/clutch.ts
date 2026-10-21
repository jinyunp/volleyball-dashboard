// 점수 상황과 클러치 (docs/05 §4.2). 랠리 시작 전 점수 기준.
import { pct } from '../round';
import { SIDES } from '../normalize';
import type { ClutchLine, ClutchState, Rally, ScoreState, Side } from '../types';

/** 세트 목표 점수: 5세트 15, 그 외 25 */
export const setTarget = (set: number): number => (set === 5 ? 15 : 25);

/** 클러치 구분 (양 팀 공통): 듀스 / 20점 이후 / 그 외 */
export function clutchState(rally: Rally): ClutchState {
  const [h, a] = rally.scoreBefore;
  const tgt = setTarget(rally.set);
  if (h >= tgt - 1 && a >= tgt - 1) return 'deuce';
  if (Math.max(h, a) >= tgt - 5) return 'after20';
  return 'normal';
}

/** 분석 팀 관점의 점수 상황 (필터용) */
export function scoreState(rally: Rally, side: Side): ScoreState {
  const c = clutchState(rally);
  if (c !== 'normal') return c;
  const [h, a] = rally.scoreBefore;
  const [mine, theirs] = side === 'home' ? [h, a] : [a, h];
  return mine > theirs ? 'leading' : mine < theirs ? 'trailing' : 'tied';
}

export function clutch(rallies: Rally[]): Record<Side, Record<ClutchState, ClutchLine>> {
  const init = () => ({ rallies: 0, won: 0, att: 0, kill: 0, attErr: 0 });
  const mk = () => ({ normal: init(), after20: init(), deuce: init() });
  const acc = { home: mk(), away: mk() };

  for (const r of rallies) {
    const state = clutchState(r);
    for (const s of SIDES) {
      const c = acc[s][state];
      c.rallies++;
      if (r.winner === s) c.won++;
      for (const p of r.plays) {
        if (p.team !== s || p.skill !== 'A') continue;
        c.att++;
        if (p.effect === '#') c.kill++;
        if (p.effect === '=' || p.effect === '/') c.attErr++;
      }
    }
  }

  const line = (c: ReturnType<typeof init>): ClutchLine => ({
    rallies: c.rallies,
    winPct: pct(c.won, c.rallies),
    attack: c.att,
    killPct: pct(c.kill, c.att),
    attackEff: pct(c.kill - c.attErr, c.att),
  });
  const out = {} as Record<Side, Record<ClutchState, ClutchLine>>;
  for (const s of SIDES) {
    out[s] = {
      normal: line(acc[s].normal),
      after20: line(acc[s].after20),
      deuce: line(acc[s].deuce),
    };
  }
  return out;
}
