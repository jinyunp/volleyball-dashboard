// 페이즈 비교: 사이드아웃 공격 vs 브레이크 포인트 공격 (서브권 기준, docs/05 §4.1)
import { pct } from '../round';
import { rallyPhase } from '../possessions';
import type { AttackPhase, PhaseLine, Rally, Side } from '../types';

export function phaseSplit(rallies: Rally[]): Record<Side, Record<AttackPhase, PhaseLine>> {
  const init = () => ({ n: 0, kill: 0, err: 0, blocked: 0 });
  const acc = {
    home: { sideout: init(), breakpoint: init() },
    away: { sideout: init(), breakpoint: init() },
  };
  for (const r of rallies) {
    for (const p of r.plays) {
      if (p.skill !== 'A') continue;
      const phase = rallyPhase(r, p.team);
      if (!phase) continue;
      const c = acc[p.team][phase];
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
    home: { sideout: line(acc.home.sideout), breakpoint: line(acc.home.breakpoint) },
    away: { sideout: line(acc.away.sideout), breakpoint: line(acc.away.breakpoint) },
  };
}
