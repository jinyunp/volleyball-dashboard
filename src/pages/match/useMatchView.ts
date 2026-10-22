// 경기 화면 공통 데이터: 필터를 적용한 랠리 (계산은 엔진 함수만 호출)
// 두 팀을 한 화면에 보여주므로, 로테이션·점수 상황 필터는 팀마다 그 팀 기준으로 적용한다.
// (예: P1 → 홈 카드는 홈이 P1 인 랠리, 원정 카드는 원정이 P1 인 랠리)
import { useMemo } from 'react';
import { filterRallies, hasRallyFilter, rallyAttacksInPhase } from '../../engine/filters';
import { SIDES } from '../../engine/normalize';
import type { Filters, MatchDoc, Rally, Side } from '../../engine/types';

export interface MatchView {
  doc: MatchDoc;
  filters: Filters;
  /** 팀별: 세트·로테이션·점수 상황 필터를 그 팀 기준으로 적용한 랠리 */
  rallies: Record<Side, Rally[]>;
  /** 위 + 페이즈 필터 (공격 플레이만 거름) — 공격 지표용 */
  attackRallies: Record<Side, Rally[]>;
  /** 랠리 필터가 켜져 있는지 ("필터 적용됨" 칩) */
  filtered: boolean;
  teamName: (s: Side) => string;
}

export function useMatchView(doc: MatchDoc, filters: Filters): MatchView {
  return useMemo(() => {
    const rallies = {} as Record<Side, Rally[]>;
    const attackRallies = {} as Record<Side, Rally[]>;
    for (const s of SIDES) {
      rallies[s] = filterRallies(doc.rallies, filters, s);
      attackRallies[s] = rallyAttacksInPhase(rallies[s], filters.phase);
    }
    return {
      doc,
      filters,
      rallies,
      attackRallies,
      filtered: hasRallyFilter(filters),
      teamName: (s: Side) => doc.meta[s].name,
    };
  }, [doc, filters]);
}
