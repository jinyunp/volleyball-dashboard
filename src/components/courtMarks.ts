// 플레이 → 코트 화살표 (표시용 변환. 지표 계산은 하지 않는다)
import type { Half } from '../config/court';
import type { Play, Rally, Side, SubZone } from '../engine/types';

/** 끝점 표시: 색 + 모양 (색만으로 구분하지 않는다) */
export type CourtMark = 'kill' | 'blocked' | 'error' | 'continue';
export const COURT_MARKS: CourtMark[] = ['kill', 'blocked', 'error', 'continue'];

export type CourtPos =
  | { half: Half; zone: number | null; subZone?: SubZone | null }
  | { half: Half; serveZone: number | null };

export interface CourtArrow {
  from: CourtPos;
  to: CourtPos;
  mark: CourtMark;
  /** 호버 문구 (예: "PA · 4C → 1B · 득점 · 블로커 2명") */
  title?: string;
  /** 흩뿌림 기준 (플레이 인덱스 등). 같은 값이면 항상 같은 위치 */
  index: number;
}

export interface CourtHeat {
  half: Half;
  zone: number;
  value: number;
  title?: string;
}

/** 평가 → 끝점 표시. 서브: # 에이스, = 범실. 공격: # 득점, / 차단당함, = 범실 */
export function playMark(p: Play): CourtMark {
  if (p.effect === '#') return 'kill';
  if (p.effect === '=') return 'error';
  if (p.effect === '/' && p.skill === 'A') return 'blocked';
  return 'continue';
}

/** 흩뿌림 기준: 경기 안에서 플레이마다 고정된 번호 */
const playIndex = (r: Rally, i: number) => r.set * 100000 + r.idx * 100 + i;

/** 서브: 자기 코트 엔드라인 밖 시작 위치 → 상대 코트 낙하 구역 */
export function serveArrows(
  rallies: Rally[],
  side: Side,
  opts: { server?: number; describe?: (p: Play) => string } = {},
): CourtArrow[] {
  const out: CourtArrow[] = [];
  for (const r of rallies) {
    r.plays.forEach((p, i) => {
      if (p.skill !== 'S' || p.team !== side || p.endZone === null) return;
      if (opts.server !== undefined && p.player !== opts.server) return;
      out.push({
        from: { half: 'near', serveZone: p.startZone },
        to: { half: 'far', zone: p.endZone, subZone: p.endSubZone },
        mark: playMark(p),
        title: opts.describe?.(p),
        index: playIndex(r, i),
      });
    });
  }
  return out;
}

/** 공격: 자기 코트 시작 구역 → 상대 코트 도착 구역 */
export function attackArrows(
  rallies: Rally[],
  side: Side,
  opts: { player?: number; combination?: string; describe?: (p: Play) => string } = {},
): CourtArrow[] {
  const out: CourtArrow[] = [];
  for (const r of rallies) {
    r.plays.forEach((p, i) => {
      if (p.skill !== 'A' || p.team !== side) return;
      if (p.startZone === null || p.endZone === null) return;
      if (opts.player !== undefined && p.player !== opts.player) return;
      if (opts.combination !== undefined && p.combination !== opts.combination) return;
      out.push({
        from: { half: 'near', zone: p.startZone, subZone: p.startSubZone },
        to: { half: 'far', zone: p.endZone, subZone: p.endSubZone },
        mark: playMark(p),
        title: opts.describe?.(p),
        index: playIndex(r, i),
      });
    });
  }
  return out;
}
