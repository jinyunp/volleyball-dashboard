// 시뮬레이션 화면 좌표 도우미 (좌표 변환 자체는 src/config/court.ts)
import { SIM_OURS, courtPoint, spotUV, type Half, type Point } from '../../config/court';
import { planOf, type SimSpot } from '../../engine/simulation';
import { useSim } from './simContext';

/** 시뮬레이션 위치 → SVG 좌표 */
export const spotPoint = (half: Half, v: SimSpot): Point => {
  const uv = spotUV(v.zone, v.sub) ?? [0.5, 0.5];
  return courtPoint(half, uv[0], uv[1]);
};

export const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** 선수의 로테이션 자리, 시작·이동 위치 (시작이 없으면 로테이션 구역 중앙) */
export function usePlayerSpots() {
  const { s, court } = useSim();
  const plan = planOf(s);
  return (id: string) => {
    const slot = Number(Object.keys(court).find((z) => court[Number(z)] === id));
    const start: SimSpot = plan.starts[id] ?? { zone: slot, sub: 'M' };
    const move = plan.moves[id] ?? null;
    return {
      slot,
      start,
      move,
      from: spotPoint(SIM_OURS, start),
      to: spotPoint(SIM_OURS, move ?? start),
    };
  };
}
