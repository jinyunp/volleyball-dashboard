// 시뮬레이션 즐겨찾기 — 관리자의 반영 전 초안 (이 브라우저 localStorage).
// 모든 사용자가 보는 목록은 관리자가 [반영] 한 public/data/simulation.json (src/sync/simulation.ts).
// 읽기·쓰기 실패(사생활 보호 모드 등)는 초안 없음으로 다룬다.
import { SIM_FAVORITES_KEY } from '../../config/simulation';
import { readSimFavorites, type SimFavorite } from '../../engine/simulation';

export type { SimFavorite };

const DRAFT_KEY = 'vd.sim.draft.v1';

/** 반영 전 초안. 없으면 null (= 반영된 목록 그대로). 예전 버전의 개인 즐겨찾기가 있으면 초안으로 옮긴다 */
export function loadDraft(): SimFavorite[] | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw !== null) return readSimFavorites(JSON.parse(raw));
    const old = localStorage.getItem(SIM_FAVORITES_KEY);
    if (old !== null) {
      const list = readSimFavorites(JSON.parse(old));
      localStorage.setItem(DRAFT_KEY, JSON.stringify(list));
      localStorage.removeItem(SIM_FAVORITES_KEY);
      return list.length ? list : null;
    }
  } catch {
    // 저장소를 못 쓰면 초안 없음
  }
  return null;
}

export function saveDraft(list: SimFavorite[]): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(list));
  } catch {
    // 저장 불가여도 화면은 그대로
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // 무시
  }
}
