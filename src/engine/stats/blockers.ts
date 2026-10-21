// 블로커 수별 공격 (docs/05 §11)
import { pct } from '../round';
import type { MatchStats, Rally, Side } from '../types';

type ByBlockers = MatchStats['teams'][Side]['attackByBlockers'];

/** 선수(등번호) → 블로커 수(0, 1, 2, 3=3명 이상) → 시도·성공률. 나온 값만 키로 둔다 */
export function attackByBlockers(rallies: Rally[]): Record<Side, ByBlockers> {
  const acc = {
    home: new Map<number, Map<number, { n: number; kill: number }>>(),
    away: new Map<number, Map<number, { n: number; kill: number }>>(),
  };
  for (const r of rallies) {
    for (const p of r.plays) {
      if (p.skill !== 'A' || p.blockers === null) continue;
      const byPlayer = acc[p.team];
      let m = byPlayer.get(p.player);
      if (!m) byPlayer.set(p.player, (m = new Map()));
      const b = Math.min(p.blockers, 3);
      let c = m.get(b);
      if (!c) m.set(b, (c = { n: 0, kill: 0 }));
      c.n++;
      if (p.effect === '#') c.kill++;
    }
  }
  const toObj = (byPlayer: (typeof acc)['home']): ByBlockers => {
    const out: ByBlockers = {};
    for (const [player, m] of [...byPlayer].sort((x, y) => x[0] - y[0])) {
      const row: ByBlockers[string] = {};
      for (const [b, c] of [...m].sort((x, y) => x[0] - y[0])) {
        row[String(b)] = { n: c.n, killPct: pct(c.kill, c.n) };
      }
      out[String(player)] = row;
    }
    return out;
  };
  return { home: toObj(acc.home), away: toObj(acc.away) };
}
