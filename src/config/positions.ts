// 포지션 매핑 — 보류 항목, 추정값 (docs/04 §6, docs/09). 이 파일 한 곳에만 둔다.
// 원본 position(0~4) 의 의미가 확정되면 여기만 고치고 다시 동기화한다.
import type { Position } from '../engine/types';

/** (추정) 0=L, 1=OH, 2=OP, 3=MB, 4=S */
export const POSITION_MAP: Record<number, Position> = { 0: 'L', 1: 'OH', 2: 'OP', 3: 'MB', 4: 'S' };

/** 화면에 "포지션(추정)" 표시를 붙여야 하는지 */
export const POSITION_IS_ESTIMATED = true;

/** 리베로 명단에 있으면 매핑과 상관없이 L */
export function mapPosition(code: number | null, isLibero: boolean): Position {
  if (isLibero) return 'L';
  return (code !== null && POSITION_MAP[code]) || 'UNKNOWN';
}
