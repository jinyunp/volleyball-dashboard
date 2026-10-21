import { create } from 'zustand';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'vd.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

/** 저장값이 있으면 그것, 없으면 OS 설정. */
export function resolveTheme(stored: string | null, systemPrefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored;
  return systemPrefersDark ? 'dark' : 'light';
}

function readStored(): string | null {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(DARK_QUERY).matches;
}

function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

interface ThemeState {
  theme: Theme;
  /** 사용자가 직접 고른 적이 있으면 true (OS 변경을 따라가지 않음) */
  explicit: boolean;
  toggle: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => {
  const stored = readStored();
  return {
    theme: resolveTheme(stored, systemPrefersDark()),
    explicit: stored === 'light' || stored === 'dark',
    toggle: () => {
      const next: Theme = get().theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // 저장 불가(사생활 보호 모드 등)여도 이번 세션에는 적용
      }
      set({ theme: next, explicit: true });
    },
  };
});

/** 앱 시작 시 한 번: 테마를 <html data-theme> 에 반영하고 OS 변경을 따라간다. */
export function initTheme(): void {
  applyTheme(useThemeStore.getState().theme);
  useThemeStore.subscribe((s) => applyTheme(s.theme));
  window.matchMedia?.(DARK_QUERY).addEventListener('change', (e) => {
    if (!useThemeStore.getState().explicit)
      useThemeStore.setState({ theme: e.matches ? 'dark' : 'light' });
  });
}
