// 필터 ↔ URL 쿼리 (docs/06 §2): ?round=1&set=1,2&rot=3&phase=sideout&score=after20&opp=TJ&from=2026-10-01&to=2026-10-31
// 팀 화면 선발 라인업: ?lineup=세터|OP|전위 OH|후위 OH (선수 ID)
// 필터와 상관없는 쿼리(예: ?c=대회)는 건드리지 않는다.
import { compareRounds, parseRound } from '../engine/filters';
import { parseLineupKey } from '../engine/lineup';
import type { Filters, Round } from '../engine/types';

export const FILTER_PARAMS = [
  'round',
  'set',
  'rot',
  'phase',
  'score',
  'opp',
  'from',
  'to',
  'lineup',
] as const;

const PHASES = ['sideout', 'breakpoint'] as const;
const SCORES = ['leading', 'tied', 'trailing', 'after20', 'deuce'] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const ints = (s: string | null, min: number, max: number): number[] | undefined => {
  if (!s) return undefined;
  const v = [...new Set(s.split(',').map(Number))]
    .filter((n) => Number.isInteger(n) && n >= min && n <= max)
    .sort((a, b) => a - b);
  return v.length ? v : undefined;
};

/** ?round=1,2,PO → [1, 2, 'PO'] (정규 → 포스트시즌 순, 잘못된 값은 버린다) */
const roundList = (s: string | null): Round[] | undefined => {
  if (!s) return undefined;
  const v = [
    ...new Set(
      s
        .split(',')
        .map(parseRound)
        .filter((r): r is Round => r !== undefined),
    ),
  ].sort(compareRounds);
  return v.length ? v : undefined;
};

const oneOf = <T extends string>(s: string | null, list: readonly T[]): T | undefined =>
  list.includes(s as T) ? (s as T) : undefined;

/** 쿼리 → 필터. 잘못된 값은 버린다 (링크를 손으로 고쳐도 깨지지 않게) */
export function parseFilterQuery(params: URLSearchParams): Filters {
  const f: Filters = {};
  const rounds = roundList(params.get('round'));
  const sets = ints(params.get('set'), 1, 5);
  const rots = ints(params.get('rot'), 1, 6);
  const phase = oneOf(params.get('phase'), PHASES);
  const score = oneOf(params.get('score'), SCORES);
  const opp = params.get('opp')?.split(',').filter(Boolean);
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const lineup = params.get('lineup');
  if (rounds) f.rounds = rounds;
  if (sets) f.sets = sets;
  if (rots) f.rotations = rots;
  if (phase) f.phase = phase;
  if (score) f.scoreState = score;
  if (opp?.length) f.opponents = [...new Set(opp)].sort();
  if (DATE.test(from) || DATE.test(to)) {
    f.dateRange = [DATE.test(from) ? from : '', DATE.test(to) ? to : ''];
  }
  if (lineup && parseLineupKey(lineup)) f.lineup = lineup;
  return f;
}

/** 필터 → 쿼리. 기존 쿼리의 필터 키만 바꾼 새 객체를 돌려준다. 같은 필터면 같은 문자열 */
export function writeFilterQuery(params: URLSearchParams, f: Filters): URLSearchParams {
  const out = new URLSearchParams(params);
  for (const k of FILTER_PARAMS) out.delete(k);
  const n = normalizeFilters(f);
  if (n.rounds) out.set('round', n.rounds.join(','));
  if (n.sets) out.set('set', n.sets.join(','));
  if (n.rotations) out.set('rot', n.rotations.join(','));
  if (n.phase) out.set('phase', n.phase);
  if (n.scoreState) out.set('score', n.scoreState);
  if (n.opponents) out.set('opp', n.opponents.join(','));
  if (n.dateRange?.[0]) out.set('from', n.dateRange[0]);
  if (n.dateRange?.[1]) out.set('to', n.dateRange[1]);
  if (n.lineup) out.set('lineup', n.lineup);
  return out;
}

/** 빈 값 제거·정렬. 쿼리를 한 번 왕복시킨 것과 같다 */
export function normalizeFilters(f: Filters): Filters {
  const q = new URLSearchParams();
  if (f.rounds?.length) q.set('round', f.rounds.join(','));
  if (f.sets?.length) q.set('set', f.sets.join(','));
  if (f.rotations?.length) q.set('rot', f.rotations.join(','));
  if (f.phase) q.set('phase', f.phase);
  if (f.scoreState) q.set('score', f.scoreState);
  if (f.opponents?.length) q.set('opp', f.opponents.join(','));
  if (f.dateRange?.[0]) q.set('from', f.dateRange[0]);
  if (f.dateRange?.[1]) q.set('to', f.dateRange[1]);
  if (f.lineup) q.set('lineup', f.lineup);
  return parseFilterQuery(q);
}

/** 필터 부분만 비교용 문자열로 */
export const filterKey = (f: Filters): string =>
  writeFilterQuery(new URLSearchParams(), f).toString();
