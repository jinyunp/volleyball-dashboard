// 관리자 설정 (A-1): 이 브라우저 localStorage 에만. GitHub 토큰은 따로 저장하고 화면에 다시 보여주지 않는다.
// 환경변수는 VITE_GOOGLE_CLIENT_ID 하나 (공개되어도 되는 값).

const SETTINGS_KEY = 'vd.admin.settings';
const TOKEN_KEY = 'vd.admin.githubToken';

export interface AdminSettings {
  rootFolderId: string;
  /** owner/repo */
  repo: string;
  branch: string;
  /** '권한관리' 구글 시트 ID. 비우면 Drive 에서 이름으로 찾는다 */
  accessSheetId: string;
  /** '선수정보' 구글 시트 ID. 비우면 Drive 에서 이름으로 찾는다 */
  playerSheetId: string;
}

export const DEFAULT_SETTINGS: AdminSettings = {
  rootFolderId: '',
  repo: '',
  branch: 'main',
  accessSheetId: '',
  playerSheetId: '',
};

const store = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function loadSettings(): AdminSettings {
  try {
    const raw = store()?.getItem(SETTINGS_KEY);
    return raw
      ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AdminSettings>) }
      : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: AdminSettings): void {
  store()?.setItem(
    SETTINGS_KEY,
    JSON.stringify({
      rootFolderId: s.rootFolderId.trim(),
      repo: s.repo.trim(),
      branch: s.branch.trim() || 'main',
      accessSheetId: parseSheetId(s.accessSheetId ?? ''),
      playerSheetId: parseSheetId(s.playerSheetId ?? ''),
    }),
  );
}

/** Drive 폴더 주소를 붙여넣어도 ID 만 뽑는다 */
export function parseFolderId(input: string): string {
  const m = input.match(/folders\/([A-Za-z0-9_-]+)/);
  return (m ? m[1]! : input).trim();
}

/** 시트 주소(docs.google.com/spreadsheets/d/<ID>/...)를 붙여넣어도 ID 만 뽑는다 */
export function parseSheetId(input: string): string {
  const m = input.match(/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
  return (m ? m[1]! : input).trim();
}

/** "owner/repo" → { owner, repo }. 형식이 틀리면 null */
export function parseRepo(input: string): { owner: string; repo: string } | null {
  const m = input.trim().match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
  return m ? { owner: m[1]!, repo: m[2]! } : null;
}

export const hasToken = (): boolean => !!store()?.getItem(TOKEN_KEY);
/** 동기화 실행 때만 읽는다. 화면·콘솔에 쓰지 않는다 */
export const readToken = (): string | null => store()?.getItem(TOKEN_KEY) ?? null;
export const saveToken = (token: string): void => store()?.setItem(TOKEN_KEY, token.trim());
export const clearToken = (): void => store()?.removeItem(TOKEN_KEY);

export const googleClientId = (): string => import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
