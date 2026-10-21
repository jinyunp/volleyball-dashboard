// 사이드아웃% / 브레이크% / 로테이션 (docs/05 §3). 서브팀이 있는 랠리만 센다.
import { pct } from '../round';
import { SIDES } from '../normalize';
import type { Rally, Ratio, Side } from '../types';

export interface SideoutBreak {
  sideout: Ratio;
  break: Ratio;
  rotations: { rotation: number; sideout: Ratio; break: Ratio }[];
}

type Acc = [won: number, n: number];
const ratio = ([won, n]: Acc): Ratio => ({ won, n, pct: pct(won, n) });

/** 표본이 이보다 작은 로테이션은 "가장 약함" 후보에서 우선 뺀다 (docs/05 §0 표본 부족) */
export const WEAKEST_MIN_N = 5;

/**
 * 가장 약한 사이드아웃 로테이션: 사이드아웃% 가 가장 낮은 것 (같으면 시도가 많은 쪽).
 * 시도 WEAKEST_MIN_N 이상인 로테이션 중에서 고르고, 없으면 시도 1 이상 중에서. 모두 0 이면 null
 */
export function weakestSideoutRotation(rotations: SideoutBreak['rotations']): number | null {
  const pick = (minN: number) =>
    rotations
      .filter((r) => r.sideout.n >= minN && r.sideout.pct !== null)
      .sort((a, b) => a.sideout.pct! - b.sideout.pct! || b.sideout.n - a.sideout.n)[0];
  return (pick(WEAKEST_MIN_N) ?? pick(1))?.rotation ?? null;
}

export function sideoutBreak(rallies: Rally[]): Record<Side, SideoutBreak> {
  const ROTS = [1, 2, 3, 4, 5, 6];
  const init = () => ({
    so: [0, 0] as Acc,
    bp: [0, 0] as Acc,
    rot: new Map(ROTS.map((i) => [i, { so: [0, 0] as Acc, bp: [0, 0] as Acc }])),
  });
  const acc = { home: init(), away: init() };

  for (const r of rallies) {
    if (!r.serveTeam) continue;
    for (const s of SIDES) {
      const k = r.serveTeam === s ? 'bp' : 'so';
      const won = r.winner === s ? 1 : 0;
      const a = acc[s][k];
      a[0] += won;
      a[1] += 1;
      const rt = acc[s].rot.get(r.rotation[s]);
      if (rt) {
        rt[k][0] += won;
        rt[k][1] += 1;
      }
    }
  }

  const out = {} as Record<Side, SideoutBreak>;
  for (const s of SIDES) {
    const a = acc[s];
    out[s] = {
      sideout: ratio(a.so),
      break: ratio(a.bp),
      rotations: ROTS.map((i) => {
        const rt = a.rot.get(i)!;
        return { rotation: i, sideout: ratio(rt.so), break: ratio(rt.bp) };
      }),
    };
  }
  return out;
}
