// 포지션 판별 — 보류 항목 (docs/04 §6, docs/09 Q1). 이 파일 한 곳에만 둔다.
// 원본 position 코드(0~4)는 의미가 확정되지 않아, 플레이 기록이 충분하면 기록으로 판별한다.
// 기록이 부족하면 코드 임시 매핑을 쓴다. 기준값을 바꾸면 "전체 다시 만들기"로 반영한다.
import type { PlayProfile, Position, PositionBasis } from '../engine/types';

/** (추정) 코드 매핑: 0=L, 1=OH, 2=OP, 3=MB, 4=S */
export const POSITION_MAP: Record<number, Position> = { 0: 'L', 1: 'OH', 2: 'OP', 3: 'MB', 4: 'S' };

/** 화면에 "추정" 표시를 붙여야 하는지 (판별 결과도 추정이다) */
export const POSITION_IS_ESTIMATED = true;

/** 판별 기준 */
export const POSITION_RULES = {
  /** 이보다 터치(세트+공격+리시브+디그)가 적으면 코드 매핑 */
  minTouches: 15,
  /** 세트가 터치의 이 비율 이상이고 공격의 setterOverAttack 배 이상 → 세터 */
  setterShare: 0.35,
  setterOverAttack: 2,
  /** 공격 중 속공 비율 이상 → 미들 블로커 */
  quickShare: 0.4,
  /** 리시브가 터치의 이 비율 이상이고 공격도 하면 → 아웃사이드 히터 */
  receiverShare: 0.15,
  /** 공격이 이보다 적으면 공격 위치로 판단하지 않는다 */
  minAttacks: 5,
};

/** 리베로 명단에 있으면 매핑과 상관없이 L */
export function mapPosition(code: number | null, isLibero: boolean): Position {
  if (isLibero) return 'L';
  return (code !== null && POSITION_MAP[code]) || 'UNKNOWN';
}

export const emptyProfile = (): PlayProfile => ({
  sets: 0,
  attacks: 0,
  receptions: 0,
  digs: 0,
  quick: 0,
  left: 0,
  middle: 0,
  right: 0,
});

export function addProfiles(a: PlayProfile, b: PlayProfile): PlayProfile {
  return {
    sets: a.sets + b.sets,
    attacks: a.attacks + b.attacks,
    receptions: a.receptions + b.receptions,
    digs: a.digs + b.digs,
    quick: a.quick + b.quick,
    left: a.left + b.left,
    middle: a.middle + b.middle,
    right: a.right + b.right,
  };
}

/**
 * 플레이 기록으로 포지션 판별.
 * 리베로 명단 → L / 세트 비중 → S / 속공 비중 → MB / 리시브도 하는 공격수 → OH /
 * 라이트에서 더 많이 공격 → OP / 그 외 공격수 → OH. 기록이 부족하면 코드 매핑.
 */
export function inferPosition(
  p: PlayProfile | undefined,
  isLibero: boolean,
  code: number | null,
): { position: Position; basis: PositionBasis } {
  if (isLibero) return { position: 'L', basis: 'libero' };
  const R = POSITION_RULES;
  const touches = p ? p.sets + p.attacks + p.receptions + p.digs : 0;
  if (!p || touches < R.minTouches) return { position: mapPosition(code, false), basis: 'code' };
  if (p.sets / touches >= R.setterShare && p.sets >= p.attacks * R.setterOverAttack)
    return { position: 'S', basis: 'plays' };
  if (p.attacks >= R.minAttacks) {
    if (p.quick / p.attacks >= R.quickShare) return { position: 'MB', basis: 'plays' };
    if (p.receptions / touches >= R.receiverShare) return { position: 'OH', basis: 'plays' };
    return { position: p.right > p.left ? 'OP' : 'OH', basis: 'plays' };
  }
  // 공격·세트 없이 리시브·디그만 → 수비 전문
  if (p.receptions + p.digs >= touches * 0.8) return { position: 'L', basis: 'plays' };
  return { position: mapPosition(code, false), basis: 'code' };
}
