// 승점 규칙 — 보류 항목, 현재 V리그 방식 (docs/05 §12, docs/09 Q6). 이 파일 한 곳에만 둔다.
//   3:0·3:1 승 3점, 3:2 승 2점, 2:3 패 1점, 그 외 패 0점
// 승패 미확정(incomplete) 경기는 승패·승점에서 빼고, 세트·점수 득실에는 넣는다 (docs/04 §7, Q2).

/** 이긴 팀 세트 수, 진 팀 세트 수 → [이긴 팀 승점, 진 팀 승점] */
export function matchPoints(winnerSets: number, loserSets: number): [number, number] {
  if (winnerSets === 3 && loserSets === 2) return [2, 1];
  return [3, 0];
}

/** 미확정 경기도 승패에 넣을지 (기본: 넣지 않음) */
export const COUNT_INCOMPLETE_IN_RECORD = false;
