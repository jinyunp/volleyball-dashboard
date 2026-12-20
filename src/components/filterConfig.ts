// 필터 바 설정 (docs/06 §5)
export type FilterKey =
  'round' | 'set' | 'rotation' | 'phase' | 'score' | 'opponent' | 'period' | 'lineup';

/** docs/06 §5: 화면별로 의미 있는 필터만 */
export const PAGE_FILTERS = {
  // 대회 화면의 라운드는 상단 드롭다운 (CompetitionPage)
  competition: ['opponent', 'period'],
  // 경기 화면의 라운드는 왼쪽 세로 탭 (대회 → 라운드 → 경기)
  match: ['set', 'rotation', 'phase', 'score'],
  team: ['round', 'set', 'rotation', 'phase', 'score', 'opponent', 'lineup', 'period'],
  player: ['round', 'set', 'rotation', 'phase', 'score', 'opponent', 'period'],
} as const satisfies Record<string, readonly FilterKey[]>;
