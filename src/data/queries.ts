// 팀원 화면 데이터 로더 (TanStack Query). index.generatedAt 이 캐시 버전이다.
import { useQueries, useQuery } from '@tanstack/react-query';
import type { SimDoc } from '../engine/simulation';
import type { CompetitionDoc, DataIndex, MatchDoc } from '../engine/types';
import { DataNotFoundError, fetchJson, SchemaMismatchError } from './fetchJson';
import type { NamesDoc } from '../names/roster';
import { competitionUrl, indexUrl, matchUrl, namesUrl, simulationUrl } from './paths';

export const queryKeys = {
  index: ['index'] as const,
  competition: (id: string, v: string) => ['competition', id, v] as const,
  match: (id: string, v: string) => ['match', id, v] as const,
  simulation: ['simulation'] as const,
  names: ['names'] as const,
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

/** 다른 사용자 화면이 새로 고침 없이 반영되도록 다시 확인하는 간격 (관리자 반영 → 배포 약 1분) */
export const SIMULATION_REFRESH_MS = 30_000;

/**
 * 전술 시뮬레이션 즐겨찾기 (관리자가 반영한 것). 파일이 아직 없으면 빈 목록.
 * 창으로 돌아올 때와 SIMULATION_REFRESH_MS 마다 다시 받는다.
 */
export function useSimulationDoc() {
  return useQuery({
    queryKey: queryKeys.simulation,
    queryFn: async (): Promise<SimDoc | null> => {
      try {
        return await fetchJson<SimDoc>(simulationUrl(), { cache: 'no-store' });
      } catch (e) {
        if (e instanceof DataNotFoundError) return null;
        throw e;
      }
    },
    // 앱 기본값(5분 동안 새로 받지 않음)과 달리 항상 최신: 창으로 돌아오면 바로, 그 밖에는 주기적으로
    staleTime: 0,
    refetchInterval: SIMULATION_REFRESH_MS,
    refetchOnWindowFocus: true,
    retry,
  });
}

/**
 * 선수·팀 이름표 (관리자가 선수정보 시트에서 반영한 것). 파일이 없으면 null → 추정 표·원본 이름.
 * 화면 전체가 같은 캐시를 쓴다 (usePlayerDisplayName / useTeamDisplayName).
 */
export function useNamesDoc() {
  return useQuery({
    queryKey: queryKeys.names,
    queryFn: async (): Promise<NamesDoc | null> => {
      try {
        return await fetchJson<NamesDoc>(namesUrl(), { cache: 'no-store' });
      } catch (e) {
        if (e instanceof DataNotFoundError) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
    retry,
  });
}
