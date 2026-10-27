// 공통 필터 적용 (docs/06 §5, docs/05 §4.2). 순수 함수.
//   - 랠리 필터: 세트, 로테이션(분석 팀 기준), 점수 상황(분석 팀 관점, 랠리 시작 전 점수)
//   - 페이즈: 서브권 기준 랠리 필터 (분석 팀이 리시브 = 사이드아웃, 서브 = 브레이크 포인트)
//   - 경기 필터: 상대팀, 기간 (KST 날짜)
import { kstDate } from './dates';
import { rallyPhase } from './possessions';
import { scoreState } from './stats/clutch';
import type { Filters, PostseasonRound, Rally, Round, Side } from './types';

/** 랠리 단위 필터가 하나라도 켜져 있는지 ("필터 적용됨" 칩) */
export function hasRallyFilter(f: Filters): boolean {
  return !!(f.sets?.length || f.rotations?.length || f.scoreState || f.phase);
}

/** 세트·로테이션·페이즈·점수 상황으로 랠리를 거른다. side = 분석 대상 팀 */
export function filterRallies(rallies: Rally[], f: Filters, side: Side): Rally[] {
  const sets = f.sets?.length ? new Set(f.sets) : null;
  const rots = f.rotations?.length ? new Set(f.rotations) : null;
  return rallies.filter(
    (r) =>
      (!sets || sets.has(r.set)) &&
      (!rots || rots.has(r.rotation[side])) &&
      (!f.phase || rallyPhase(r, side) === f.phase) &&
      (!f.scoreState || scoreState(r, side) === f.scoreState),
  );
}

/** 'YYYY-MM-DD' 또는 ISO → 비교용 'YYYYMMDD' (KST) */
const dayKey = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.replace(/-/g, '') : kstDate(d));

/**
 * 경기 단위 필터 (라운드·상대팀·기간).
 * teamCode 를 주면 상대 = 그 팀의 맞상대, 없으면 두 팀 중 하나라도 해당하면 통과 (대회 화면).
 */
export function matchPassesFilters(
  m: { date: string; home: string; away: string; round?: Round | null },
  f: Filters,
  teamCode?: string,
): boolean {
  if (f.rounds?.length && (m.round == null || !f.rounds.includes(m.round))) return false;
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

/** 포스트시즌 순서: 준플레이오프 → 플레이오프 → 챔프전 */
export const POSTSEASON_ROUNDS: readonly PostseasonRound[] = ['SPO', 'PO', 'CH'];

/** 라운드 정렬: 정규 라운드 번호 오름차순, 그 뒤에 포스트시즌 */
export function compareRounds(a: Round, b: Round): number {
  const rank = (r: Round) =>
    typeof r === 'number' ? r : 1000 + POSTSEASON_ROUNDS.indexOf(r as PostseasonRound);
  return rank(a) - rank(b);
}

/** 문자열(URL 쿼리·선택 상자 값) → 라운드. 잘못된 값은 undefined */
export function parseRound(s: string): Round | undefined {
  const t = s.trim().toUpperCase();
  if (/^\d+$/.test(t)) {
    const n = Number(t);
    return n >= 1 && n <= 99 ? n : undefined;
  }
  return (POSTSEASON_ROUNDS as readonly string[]).includes(t) ? (t as PostseasonRound) : undefined;
}

/** 경기 목록에 있는 라운드 (정규 → 포스트시즌 순). 라운드 없는 파일만 있으면 빈 배열 */
export function availableRounds(matches: { round?: Round | null }[]): Round[] {
  const s = new Set<Round>();
  for (const m of matches) if (m.round != null) s.add(m.round);
  return [...s].sort(compareRounds);
}
