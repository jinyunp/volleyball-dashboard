// 시뮬레이션 화면 공용 상태 (카드·코트가 함께 쓴다). 상태 계산은 engine/simulation.ts
import { createContext, useContext } from 'react';
import type { SimSpot, SimState } from '../../engine/simulation';
import type { PlayerMeta, Position } from '../../engine/types';

/** 코트에서 고르는 대상 */
export type SimPick =
  { kind: 'start' | 'move'; id: string } | { kind: 'oppTo' | 'setTo' | 'attackTo' } | null;

export interface SimCtx {
  s: SimState;
  /** 관리자 편집 중 (아니면 보기 전용: 즐겨찾기·선수 선택·로테이션만) */
  canEdit: boolean;
  /** 설정 바꾸기 (관리자 편집 중에만) */
  update: (fn: (s: SimState) => SimState) => void;
  /** 로테이션 보기 (모든 사용자) */
  setRotation: (r: number) => void;
  /** 대상 팀 명단 (등번호순) */
  players: PlayerMeta[];
  player: (id: string | null | undefined) => PlayerMeta | undefined;
  positionOf: (id: string) => Position | undefined;
  /** "#7 허수봉" (언어에 맞는 이름) */
  label: (id: string | null | undefined) => string;
  /** 지금 로테이션의 코트 (자리 → 선수 ID) */
  court: Record<number, string>;
  teamName: string;
  pick: SimPick;
  setPick: (p: SimPick) => void;
  selected: string | null;
  setSelected: (id: string | null) => void;
  /** 위치 표시: "5A" / "5 중앙" */
  spotText: (v: SimSpot | null | undefined) => string;
}

export const SimContext = createContext<SimCtx | null>(null);

export function useSim(): SimCtx {
  const c = useContext(SimContext);
  if (!c) throw new Error('SimContext 밖에서 useSim');
  return c;
}

/** 같은 대상을 다시 누르면 해제 */
export function samePick(a: SimPick, b: SimPick): boolean {
  if (!a || !b || a.kind !== b.kind) return false;
  return 'id' in a && 'id' in b ? a.id === b.id : true;
}
