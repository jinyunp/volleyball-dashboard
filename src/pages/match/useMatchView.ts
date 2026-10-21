// 경기 화면 공통 데이터: 필터를 적용한 랠리 (계산은 엔진 함수만 호출)
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { filterRallies, hasRallyFilter, rallyAttacksInPhase } from '../../engine/filters';
import type { Filters, MatchDoc, Rally, Side } from '../../engine/types';

export interface MatchView {
  doc: MatchDoc;
  filters: Filters;
  /** 분석 팀 (로테이션 필터 기준, 팀별 카드) */
  side: Side;
  /** 세트·로테이션·점수 상황 필터 적용 */
  rallies: Rally[];
  /** 위 + 페이즈 필터 (공격 플레이만 거름) — 공격 지표용 */
  attackRallies: Rally[];
  /** 랠리 필터가 켜져 있는지 ("필터 적용됨" 칩) */
  filtered: boolean;
  teamName: (s: Side) => string;
}

export function useMatchView(doc: MatchDoc, filters: Filters, side: Side): MatchView {
  return useMemo(() => {
    const rallies = filterRallies(doc.rallies, filters, side);
    return {
      doc,
      filters,
      side,
      rallies,
      attackRallies: rallyAttacksInPhase(rallies, filters.phase),
      filtered: hasRallyFilter(filters),
      teamName: (s: Side) => doc.meta[s].name,
    };
  }, [doc, filters, side]);
}

/** 분석 팀: URL ?team=away (기본 home) */
export function useSideParam(): [Side, (s: Side) => void] {
  const [params, setParams] = useSearchParams();
  const side: Side = params.get('team') === 'away' ? 'away' : 'home';
  const set = (s: Side) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (s === 'home') next.delete('team');
        else next.set('team', s);
        return next;
      },
      { replace: true },
    );
  return [side, set];
}
