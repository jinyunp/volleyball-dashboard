// 공통 필터 적용 (docs/06 §5, docs/05 §4.2). 순수 함수.
//   - 랠리 필터: 세트, 로테이션(분석 팀 기준), 점수 상황(분석 팀 관점, 랠리 시작 전 점수)
//   - 페이즈: 공격 집계에서만 적용 (서브·리시브 지표는 그대로)
//   - 경기 필터: 상대팀, 기간 (KST 날짜)
import { kstDate } from './dates';
import { attackPhase } from './possessions';
import { scoreState } from './stats/clutch';
import type { AttackPhase, Filters, Play, Rally, Side } from './types';

/** 랠리 단위 필터가 하나라도 켜져 있는지 ("필터 적용됨" 칩) */
export function hasRallyFilter(f: Filters): boolean {
  return !!(f.sets?.length || f.rotations?.length || f.scoreState || f.phase);
}

/** 세트·로테이션·점수 상황으로 랠리를 거른다. side = 분석 대상 팀 */
export function filterRallies(rallies: Rally[], f: Filters, side: Side): Rally[] {
  const sets = f.sets?.length ? new Set(f.sets) : null;
  const rots = f.rotations?.length ? new Set(f.rotations) : null;
  return rallies.filter(
    (r) =>
      (!sets || sets.has(r.set)) &&
      (!rots || rots.has(r.rotation[side])) &&
      (!f.scoreState || scoreState(r, side) === f.scoreState),
  );
}

/** 공격 플레이가 페이즈 조건에 맞는지. phase 가 없으면 항상 true */
export function attackInPhase(rally: Rally, attack: Play, phase?: AttackPhase): boolean {
  return !phase || attackPhase(rally.plays, attack) === phase;
}

/**
 * 공격 집계용: 페이즈에 맞지 않는 A 플레이만 뺀 랠리 사본.
 * 서브·리시브 등 다른 플레이와 랠리 승패는 그대로 두므로, 이 결과는 공격 지표에만 쓴다.
 */
export function rallyAttacksInPhase(rallies: Rally[], phase?: AttackPhase): Rally[] {
  if (!phase) return rallies;
  return rallies.map((r) => ({
    ...r,
    plays: r.plays.filter((p) => p.skill !== 'A' || attackPhase(r.plays, p) === phase),
  }));
}

/** 'YYYY-MM-DD' 또는 ISO → 비교용 'YYYYMMDD' (KST) */
const dayKey = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.replace(/-/g, '') : kstDate(d));

/**
 * 경기 단위 필터 (상대팀·기간).
 * teamCode 를 주면 상대 = 그 팀의 맞상대, 없으면 두 팀 중 하나라도 해당하면 통과 (대회 화면).
 */
export function matchPassesFilters(
  m: { date: string; home: string; away: string },
  f: Filters,
  teamCode?: string,
): boolean {
  if (f.opponents?.length) {
    const opp = new Set(f.opponents);
    if (teamCode) {
      const other = m.home === teamCode ? m.away : m.away === teamCode ? m.home : null;
      if (!other || !opp.has(other)) return false;
    } else if (!opp.has(m.home) && !opp.has(m.away)) {
      return false;
    }
  }
  if (f.dateRange) {
    const day = kstDate(m.date);
    const [from, to] = f.dateRange;
    if ((from && day < dayKey(from)) || (to && day > dayKey(to))) return false;
  }
  return true;
}
