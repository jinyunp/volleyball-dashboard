// 페이즈 비교: 사이드아웃 공격 vs 트랜지션 공격 (docs/05 §4.1)
import { pct } from '../round';
import { attackPhase } from '../possessions';
import type { AttackPhase, PhaseLine, Rally, Side } from '../types';

export function phaseSplit(rallies: Rally[]): Record<Side, Record<AttackPhase, PhaseLine>> {
  const init = () => ({ n: 0, kill: 0, err: 0, blocked: 0 });
  const acc = {
    home: { sideout: init(), transition: init() },
    away: { sideout: init(), transition: init() },
  };
  for (const r of rallies) {
    for (const p of r.plays) {
      if (p.skill !== 'A') continue;
      const c = acc[p.team][attackPhase(r.plays, p)];
      c.n++;
      if (p.effect === '#') c.kill++;
      else if (p.effect === '=') c.err++;
      else if (p.effect === '/') c.blocked++;
    }
  }
  const line = (c: ReturnType<typeof init>): PhaseLine => ({
    n: c.n,
    kill: c.kill,
    killPct: pct(c.kill, c.n),
    eff: pct(c.kill - c.err - c.blocked, c.n),
  });
  return {
    home: { sideout: line(acc.home.sideout), transition: line(acc.home.transition) },
    away: { sideout: line(acc.away.sideout), transition: line(acc.away.transition) },
  };
}
