// 시뮬레이션 즐겨찾기: 이 브라우저 localStorage (서버 없는 정적 사이트라 공유 저장소가 없다).
// 읽기·쓰기 실패(사생활 보호 모드 등)는 빈 목록으로 다룬다.
import { SIM_FAVORITES_KEY } from '../../config/simulation';

export interface SimFavorite {
  name: string;
  savedAt: string;
  /** SimState (불러올 때 engine readSimState 로 검증) */
  state: unknown;
}

export function loadFavorites(): SimFavorite[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SIM_FAVORITES_KEY) ?? '[]') as unknown;
    return Array.isArray(raw)
      ? raw.filter(
          (f): f is SimFavorite =>
            typeof f === 'object' && f !== null && typeof (f as SimFavorite).name === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

export function saveFavorites(list: SimFavorite[]): void {
  try {
    localStorage.setItem(SIM_FAVORITES_KEY, JSON.stringify(list));
  } catch {
    // 저장 불가여도 화면은 그대로
  }
}
