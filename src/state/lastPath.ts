// 탭(대회·경기·팀·선수·시뮬레이션)마다 마지막으로 본 화면을 기억한다. 필터·범위·선택이 모두 URL 에 있으므로 URL 을 저장한다.
// 이 브라우저 localStorage (편의 기능 — 없어도 기본 화면으로 동작)
import { useEffect } from 'react';
import { useLocation } from 'react-router';

export type Section = 'c' | 'm' | 't' | 'p' | 's';
export const SECTIONS: Section[] = ['c', 'm', 't', 'p', 's'];
const KEY = 'vd.lastPath';

export function sectionOf(pathname: string): Section | null {
  const s = pathname.split('/')[1];
  return (SECTIONS as string[]).includes(s ?? '') ? (s as Section) : null;
}

function read(): Partial<Record<Section, string>> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<Section, string>>;
  } catch {
    return {};
  }
}

/** 탭 메뉴가 갈 주소: 마지막으로 본 화면, 없으면 /c, /m … */
export function lastPath(section: Section): string {
  const p = read()[section];
  return p && sectionOf(p) === section ? p : `/${section}`;
}

/** Layout 에 한 번: 화면이 바뀔 때마다 그 탭의 마지막 주소를 저장 */
export function useRememberPath(): void {
  const { pathname, search } = useLocation();
  useEffect(() => {
    const s = sectionOf(pathname);
    // 상세 화면(ID 가 있는 주소)만 저장한다. /c 처럼 비어 있는 주소는 곧 기본 화면으로 이동한다
    if (!s || pathname.split('/').filter(Boolean).length < 2) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...read(), [s]: pathname + search }));
    } catch {
      // 저장 불가여도 화면은 그대로
    }
  }, [pathname, search]);
}
