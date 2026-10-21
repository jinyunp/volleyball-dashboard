// 서브 전략·리시브 분포 (docs/05 §10). 서브 타깃은 M9.
import type { Rally, Side } from '../types';

/** 리시버(등번호) → 리시브 구역(startZone) → 건수. 나온 값만 키로, 등번호·구역 순 */
export function receptionZones(
  rallies: Rally[],
): Record<Side, Record<string, Record<string, number>>> {
  const acc = {
    home: new Map<number, Map<number, number>>(),
    away: new Map<number, Map<number, number>>(),
  };
  for (const r of rallies) {
    for (const p of r.plays) {
      if (p.skill !== 'R' || !p.startZone) continue;
      let m = acc[p.team].get(p.player);
      if (!m) acc[p.team].set(p.player, (m = new Map()));
      m.set(p.startZone, (m.get(p.startZone) ?? 0) + 1);
    }
  }
  // 참고 구현은 문자열 키 순으로 정렬한다 ("10" < "6")
  const byKey = <T>(m: Map<number, T>) =>
    [...m].map(([k, v]) => [String(k), v] as const).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const toObj = (m: (typeof acc)['home']) =>
    Object.fromEntries(byKey(m).map(([k, zones]) => [k, Object.fromEntries(byKey(zones))]));
  return { home: toObj(acc.home), away: toObj(acc.away) };
}

/** 리시브 구역별 합계 (히트맵용) */
export function receptionZoneTotals(
  rallies: Rally[],
  side: Side,
  player?: number,
): Map<number, number> {
  const out = new Map<number, number>();
  for (const r of rallies) {
    for (const p of r.plays) {
      if (p.skill !== 'R' || p.team !== side || !p.startZone) continue;
      if (player !== undefined && p.player !== player) continue;
      out.set(p.startZone, (out.get(p.startZone) ?? 0) + 1);
    }
  }
  return out;
}
