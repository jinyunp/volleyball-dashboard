// 팀원 화면 데이터 로더 (TanStack Query). index.generatedAt 이 캐시 버전이다.
import { useQueries, useQuery } from '@tanstack/react-query';
import type { CompetitionDoc, DataIndex, MatchDoc } from '../engine/types';
import { DataNotFoundError, fetchJson, SchemaMismatchError } from './fetchJson';
import { competitionUrl, indexUrl, matchUrl } from './paths';

export const queryKeys = {
  index: ['index'] as const,
  competition: (id: string, v: string) => ['competition', id, v] as const,
  match: (id: string, v: string) => ['match', id, v] as const,
};

/** 없음·형식 불일치는 다시 시도해도 같으므로 재시도하지 않는다 */
const retry = (count: number, err: unknown) =>
  !(err instanceof DataNotFoundError || err instanceof SchemaMismatchError) && count < 2;

export function useIndex() {
  return useQuery({
    queryKey: queryKeys.index,
    queryFn: () => fetchJson<DataIndex>(indexUrl(), { cache: 'no-store' }),
    retry,
  });
}

export function useCompetition(id: string | undefined) {
  const v = useIndex().data?.generatedAt;
  return useQuery({
    queryKey: queryKeys.competition(id ?? '', v ?? ''),
    queryFn: () => fetchJson<CompetitionDoc>(competitionUrl(id!, v!)),
    enabled: !!id && !!v,
    staleTime: Infinity,
    retry,
  });
}

export function useMatch(id: string | undefined) {
  const v = useIndex().data?.generatedAt;
  return useQuery({
    queryKey: queryKeys.match(id ?? '', v ?? ''),
    queryFn: () => fetchJson<MatchDoc>(matchUrl(id!, v!)),
    enabled: !!id && !!v,
    staleTime: Infinity,
    retry,
  });
}

/** 여러 경기 (팀·선수 화면 누적). 모두 받을 때까지 data 는 undefined */
export function useMatches(ids: string[]) {
  const v = useIndex().data?.generatedAt;
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: queryKeys.match(id, v ?? ''),
      queryFn: () => fetchJson<MatchDoc>(matchUrl(id, v!)),
      enabled: !!v,
      staleTime: Infinity,
      retry,
    })),
    combine: (results) => ({
      data: results.every((r) => r.data) ? results.map((r) => r.data!) : undefined,
      isPending: results.some((r) => r.isPending),
      error: results.find((r) => r.error)?.error ?? null,
      loaded: results.filter((r) => r.data).length,
      total: results.length,
    }),
  });
}

/** `/` 에서 열 대회: order 가 작은 것 → 최근 경기가 있는 것 */
export function pickDefaultCompetition(index: DataIndex): string | null {
  const sorted = [...index.competitions].sort(
    (a, b) =>
      (a.order ?? Infinity) - (b.order ?? Infinity) ||
      (b.dateRange?.[1] ?? '').localeCompare(a.dateRange?.[1] ?? ''),
  );
  return sorted[0]?.id ?? null;
}

/** 여러 대회 (팀·선수 화면의 대회 평균). 모두 받을 때까지 data 는 undefined */
export function useCompetitions(ids: string[]) {
  const v = useIndex().data?.generatedAt;
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: queryKeys.competition(id, v ?? ''),
      queryFn: () => fetchJson<CompetitionDoc>(competitionUrl(id, v!)),
      enabled: !!v,
      staleTime: Infinity,
      retry,
    })),
    combine: (results) => ({
      data: results.every((r) => r.data) ? results.map((r) => r.data!) : undefined,
      error: results.find((r) => r.error)?.error ?? null,
    }),
  });
}
