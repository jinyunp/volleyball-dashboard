// 코트 구역·세부구역 좌표 — 보류 항목, 추정값 (docs/03 §5.3). 좌표 변환은 이 파일 한 곳에서만.
//
// 각 팀은 자기 코트를 아래 방향으로 본다 (row 0 = 네트 쪽, col 0 = 왼쪽):
//   4 3 2   전위
//   7 8 9   중간
//   5 6 1   후위 (엔드라인 쪽)
//
// 화면(<Court>)은 세로. OWN_COURT 가 'top' 이면 위 = 자기 코트(near), 아래 = 상대 코트(far):
// 서브·공격이 위에서 아래로 향한다. 좌우까지 180° 돌려 그리므로 구역 배치는 일관된다.
// 좌표 단위: 코트 9m = 90. 한쪽 코트 90×90, 엔드라인 밖 서브 구역 SERVE_MARGIN.
import type { SubZone } from '../engine/types';

export const COURT_W = 90;
export const HALF_H = 90;
export const SERVE_MARGIN = 14;
/** 전체 SVG 높이: 서브 구역 + 상대 코트 + 자기 코트 + 서브 구역 */
export const COURT_H = SERVE_MARGIN * 2 + HALF_H * 2;
/** 네트 y */
export const NET_Y = SERVE_MARGIN + HALF_H;
const ZONE = COURT_W / 3;

export type Half = 'near' | 'far';

/** 자기 코트(서브·공격하는 팀)를 화면 위에 그릴지 아래에 그릴지 */
export const OWN_COURT: 'top' | 'bottom' = 'top';

/**
 * 리시브 그림은 리시브하는 팀을 상대 코트 자리(아래)에 그린다.
 * 서브가 위에서 내려와 아래에서 받는 방향으로 서브 맵과 맞추고,
 * 상대 서브 맵의 낙하 구역과 리시브 구역이 화면의 같은 자리에 오게 한다.
 */
export const RECEPTION_HALF: Half = 'far';

/** 구역 → [col, row] (자기 코트 기준, row 0 = 네트 쪽) */
export const ZONE_GRID: Record<number, [col: number, row: number]> = {
  4: [0, 0],
  3: [1, 0],
  2: [2, 0],
  7: [0, 1],
  8: [1, 1],
  9: [2, 1],
  5: [0, 2],
  6: [1, 2],
  1: [2, 2],
};

/**
 * 세부구역 → 구역 안 사분면 중심 [x, y] (0~1, 자기 코트 기준, y 0 = 네트 쪽, x 0 = 왼쪽). docs/09 Q5 확인:
 * 중앙선 아래 팀(화면) A = 우측 하단, B = 우측 상단, C = 좌측 상단, D = 좌측 하단
 * 중앙선 위 팀(화면)   A = 좌측 상단, B = 좌측 하단, C = 우측 하단, D = 우측 상단 (180° 회전, 같은 자기 코트 좌표)
 * → 자기 코트 기준 A = 엔드라인 쪽 오른쪽, B = 네트 쪽 오른쪽, C = 네트 쪽 왼쪽, D = 엔드라인 쪽 왼쪽
 */
export const SUBZONE_POS: Record<SubZone, [x: number, y: number]> = {
  A: [0.75, 0.75],
  B: [0.75, 0.25],
  C: [0.25, 0.25],
  D: [0.25, 0.75],
};

/**
 * (추정) 서브 시작 구역 → 엔드라인 밖 가로 위치 (0~1, 자기 코트 기준 왼쪽 0).
 * 1 = 오른쪽, 6 = 가운데, 5 = 왼쪽, 7 = 5와 6 사이, 9 = 6과 1 사이
 */
export const SERVE_START_X: Record<number, number> = {
  5: 1 / 6,
  7: 1 / 3,
  6: 1 / 2,
  9: 2 / 3,
  1: 5 / 6,
};

export interface Point {
  x: number;
  y: number;
}

/** 자기 코트 기준 좌표(0~1, y 0 = 네트) → SVG 좌표. far 는 180° 돌려서 그린다 */
function place(half: Half, u: number, v: number): Point {
  const p =
    half === 'near'
      ? { x: u * COURT_W, y: NET_Y + v * HALF_H }
      : { x: (1 - u) * COURT_W, y: NET_Y - v * HALF_H };
  // 자기 코트를 위에: 그림 전체를 180° 돌린다 (NET_Y 는 가운데라 그대로)
  return OWN_COURT === 'top' ? { x: COURT_W - p.x, y: COURT_H - p.y } : p;
}

/** 자기 코트 기준 좌표(0~1) → SVG (시뮬레이션의 공격각 등 구역 안 임의 위치) */
export function courtPoint(half: Half, u: number, v: number): Point {
  return place(half, u, v);
}

/** 시뮬레이션: 우리 팀은 화면 아래, 상대는 위 (OWN_COURT 와 상관없이) */
export const SIM_OURS: Half = OWN_COURT === 'top' ? 'far' : 'near';
export const SIM_OPP: Half = OWN_COURT === 'top' ? 'near' : 'far';

/** 시뮬레이션 위치: 세부구역 A~D 또는 구역 중앙(M) */
export type SimSub = SubZone | 'M';

/** 시뮬레이션 위치 → 자기 코트 기준 (u, v) */
export function spotUV(zone: number, sub: SimSub): [u: number, v: number] | null {
  const g = ZONE_GRID[zone];
  if (!g) return null;
  const [sx, sy] = sub === 'M' ? [0.5, 0.5] : SUBZONE_POS[sub];
  return [(g[0] + sx) / 3, (g[1] + sy) / 3];
}

/** 구역(·세부구역) 중심. 세부구역이 없으면 구역 중심 */
export function zonePoint(half: Half, zone: number, subZone?: SubZone | null): Point | null {
  const g = ZONE_GRID[zone];
  if (!g) return null;
  const [sx, sy] = subZone ? SUBZONE_POS[subZone] : [0.5, 0.5];
  return place(half, (g[0] + sx) / 3, (g[1] + sy) / 3);
}

/** 구역 사각형 (히트맵·격자) */
export function zoneRect(
  half: Half,
  zone: number,
): { x: number; y: number; w: number; h: number } | null {
  const g = ZONE_GRID[zone];
  if (!g) return null;
  const a = place(half, g[0] / 3, g[1] / 3);
  const b = place(half, (g[0] + 1) / 3, (g[1] + 1) / 3);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: ZONE, h: ZONE };
}

/** 서브 시작점: 엔드라인 밖 */
export function serveStartPoint(half: Half, zone: number | null): Point {
  const u = (zone !== null && SERVE_START_X[zone]) || 0.5;
  return place(half, u, 1 + (SERVE_MARGIN * 0.55) / HALF_H);
}

/** 겹친 점 흩뿌림 최대 거리 (좌표 단위, 화면에서 약 ±5px) */
export const JITTER = 1.8;

/**
 * 결정적 흩뿌림: 같은 인덱스면 항상 같은 위치 (Math.random 금지 — 다시 그려도 그대로).
 * 정수 해시로 [-JITTER, JITTER] 범위의 dx, dy.
 */
export function jitter(index: number): Point {
  const h = (n: number) => {
    let x = (n | 0) ^ 0x9e3779b9;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    x ^= x >>> 16;
    return (x >>> 0) / 0xffffffff;
  };
  return { x: (h(index * 2) * 2 - 1) * JITTER, y: (h(index * 2 + 1) * 2 - 1) * JITTER };
}
