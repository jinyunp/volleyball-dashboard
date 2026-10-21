// 공통 필터 상태 (Zustand) + URL 쿼리 동기화. URL 을 붙여넣으면 같은 필터가 복원된다.
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { create } from 'zustand';
import type { Filters } from '../engine/types';
import { filterKey, normalizeFilters, parseFilterQuery, writeFilterQuery } from './filterQuery';

interface FilterState {
  filters: Filters;
  /** 일부만 바꾼다. undefined 를 주면 그 필터를 끈다 */
  setFilters: (patch: Partial<Filters>) => void;
  reset: () => void;
}

export const useFilterStore = create<FilterState>((set, get) => ({
  filters: {},
  setFilters: (patch) => set({ filters: normalizeFilters({ ...get().filters, ...patch }) }),
  reset: () => set({ filters: {} }),
}));

export const useFilters = () => useFilterStore((s) => s.filters);

/**
 * 앱에 한 번 마운트한다 (Layout).
 * - URL 이 바뀌면(링크 이동·뒤로 가기·붙여넣기) → 스토어
 * - 스토어가 바뀌면(필터 바 조작) → URL (history 를 쌓지 않도록 replace)
 */
export function useFilterUrlSync(): void {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const fromUrl = parseFilterQuery(new URLSearchParams(location.search));
    if (filterKey(fromUrl) !== filterKey(useFilterStore.getState().filters)) {
      useFilterStore.setState({ filters: fromUrl });
    }
  }, [location.search]);

  useEffect(
    () =>
      useFilterStore.subscribe((s) => {
        const current = new URLSearchParams(window.location.search);
        if (filterKey(parseFilterQuery(current)) === filterKey(s.filters)) return;
        const search = writeFilterQuery(current, s.filters).toString();
        void navigate(
          { pathname: window.location.pathname, search: search ? `?${search}` : '' },
          { replace: true },
        );
      }),
    [navigate],
  );
}
