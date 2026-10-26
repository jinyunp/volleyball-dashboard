// 포지션 판별 (docs/04 §6, docs/09 Q1). 이 파일 한 곳에만 둔다.
// 원본 position 코드 매핑이 기본 (Q1 확인: 0=L, 1=OH, 2=OP, 3=MB, 4=S).
// 플레이 기록이 매핑과 분명히 다를 때만 기록으로 보정한다. 기준을 바꾸면 "전체 다시 만들기"로 반영한다.
import type { PlayProfile, Position, PositionBasis } from '../engine/types';

/** 코드 매핑: 0=L, 1=OH, 2=OP, 3=MB, 4=S */
export const POSITION_MAP: Record<number, Position> = { 0: 'L', 1: 'OH', 2: 'OP', 3: 'MB', 4: 'S' };

/** 보정 기준 — 기록이 이 정도로 분명할 때만 코드 매핑을 뒤집는다 */
export const POSITION_RULES = {
  /** 이보다 터치(세트+공격+리시브+디그)가 적으면 보정하지 않는다 */
  minTouches: 20,
  /** 세트가 터치의 이 비율 이상이고 공격의 setterOverAttack 배 이상 → 세터 */
  setterShare: 0.45,
  setterOverAttack: 3,
  /** 공격이 이보다 적으면 공격수 포지션으로 보정하지 않는다 */
  minAttacks: 10,
  /** 공격 중 속공 비율 이상 → 미들 블로커 */
  quickShare: 0.6,
  /** 리시브가 터치의 이 비율 미만이고, 라이트 공격이 레프트의 rightOverLeft 배 이상 → 아포짓 */
  opMaxReceiverShare: 0.1,
  rightOverLeft: 2,
  /** 리시브가 터치의 이 비율 이상이고 레프트 공격이 라이트 이상 → 아웃사이드 히터 */
  ohMinReceiverShare: 0.2,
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

/** 기록이 분명하게 가리키는 포지션. 애매하면 null */
export function positionFromPlays(p: PlayProfile): Position | null {
  const R = POSITION_RULES;
  const touches = p.sets + p.attacks + p.receptions + p.digs;
  if (touches < R.minTouches) return null;
  if (p.sets / touches >= R.setterShare && p.sets >= p.attacks * R.setterOverAttack) return 'S';
  if (p.attacks < R.minAttacks) return null;
  if (p.quick / p.attacks >= R.quickShare) return 'MB';
  const rec = p.receptions / touches;
  if (rec < R.opMaxReceiverShare && p.right >= p.left * R.rightOverLeft && p.right > 0) return 'OP';
  if (rec >= R.ohMinReceiverShare && p.left >= p.right) return 'OH';
  return null;
}

/**
 * 포지션: 리베로 명단 → L / 코드 매핑 (기본) / 기록이 매핑과 분명히 다르면 기록으로 보정 (basis 'plays')
 */
export function inferPosition(
  p: PlayProfile | undefined,
  isLibero: boolean,
  code: number | null,
): { position: Position; basis: PositionBasis } {
  if (isLibero) return { position: 'L', basis: 'libero' };
  const mapped = mapPosition(code, false);
  const fromPlays = p ? positionFromPlays(p) : null;
  if (fromPlays && fromPlays !== mapped) return { position: fromPlays, basis: 'plays' };
  return { position: mapped, basis: 'code' };
}
