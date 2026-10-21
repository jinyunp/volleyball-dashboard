// 필터 바 설정 (docs/06 §5)
export type FilterKey = 'set' | 'rotation' | 'phase' | 'score' | 'opponent' | 'period';

/** docs/06 §5: 화면별로 의미 있는 필터만 */
export const PAGE_FILTERS = {
  competition: ['opponent', 'period'],
  match: ['set', 'rotation', 'phase', 'score'],
  team: ['set', 'rotation', 'phase', 'score', 'opponent', 'period'],
  player: ['set', 'rotation', 'phase', 'score', 'opponent', 'period'],
} as const satisfies Record<string, readonly FilterKey[]>;
