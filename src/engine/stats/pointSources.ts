// 득점 원천과 경기요약 visual (docs/05 §2)
import { OPP, SIDES } from '../normalize';
import type { MatchSummaryVisual, PointSource, Rally, Side, SkillBox } from '../types';

const SOURCE_BY_SKILL: Partial<Record<string, PointSource>> = {
  A: 'attack',
  B: 'block',
  S: 'serve',
};

/** 랠리 승리팀 W 의 플레이를 뒤에서부터 보며 첫 A#/B#/S#. 없으면 상대 범실 */
export function pointSource(rally: Rally): PointSource {
  for (let i = rally.plays.length - 1; i >= 0; i--) {
    const p = rally.plays[i]!;
    const src = SOURCE_BY_SKILL[p.skill];
    if (p.team === rally.winner && p.effect === '#' && src) return src;
  }
  return 'opponentError';
}

export function pointSources(rallies: Rally[]): Record<Side, Record<PointSource, number>> {
  const zero = (): Record<PointSource, number> => ({
    attack: 0,
    block: 0,
    serve: 0,
    opponentError: 0,
  });
  const out = { home: zero(), away: zero() };
  for (const r of rallies) out[r.winner][pointSource(r)]++;
  return out;
}

export function matchSummary(
  sources: Record<Side, Record<PointSource, number>>,
  teams: Record<Side, SkillBox>,
): Record<Side, MatchSummaryVisual> {
  const out = {} as Record<Side, MatchSummaryVisual>;
  for (const s of SIDES) {
    const src = sources[s];
    const t = teams[s];
    out[s] = {
      totalPoints: src.attack + src.block + src.serve + src.opponentError,
      attackKillPct: t.attack.killPct,
      attackPoints: src.attack,
      blockPoints: src.block,
      servePoints: src.serve,
      opponentErrors: src.opponentError,
      digSuccess: t.dig.success,
      receptionPositive: t.reception.positive,
      setAssists: t.set.assist,
      // 범실 = 상대 팀이 우리 범실로 얻은 점수
      errors: sources[OPP[s]].opponentError,
    };
  }
  return out;
}
