// 로테이션 표시 순서 (P1 → P6 → P5 → P4 → P3 → P2). 세터가 도는 순서와 같다.
// 엔진 출력은 1~6 순서 그대로 두고, 화면에서만 이 순서로 보여 준다.

export const ROTATION_ORDER = [1, 6, 5, 4, 3, 2] as const;

/** 로테이션 번호 배열 또는 { rotation } 목록을 표시 순서로 */
export function byRotationOrder<T>(items: T[], rotationOf: (x: T) => number): T[] {
  const rank = (r: number) => {
    const i = (ROTATION_ORDER as readonly number[]).indexOf(r);
    return i < 0 ? ROTATION_ORDER.length + r : i;
  };
  return [...items].sort((a, b) => rank(rotationOf(a)) - rank(rotationOf(b)));
}
