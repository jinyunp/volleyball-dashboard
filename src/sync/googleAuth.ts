// Google Identity Services 토큰 모델 로그인 (docs/02 §4). drive.readonly, 1시간 유효, 메모리에만 보관.
// 스크립트는 /admin 화면에서만 불러온다 (loadGis).

export const GIS_SRC = 'https://accounts.google.com/gsi/client';
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

/** Drive 호출이 쓰는 토큰 공급자. 401 이면 refresh() 로 다시 받는다 */
export interface TokenProvider {
  get(): Promise<string>;
  refresh(): Promise<string>;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface GisWindow {
  google?: {
    accounts: {
      oauth2: {
        initTokenClient(cfg: {
          client_id: string;
          scope: string;
          callback: (r: TokenResponse) => void;
          error_callback?: (e: { type: string }) => void;
        }): { requestAccessToken(o?: { prompt?: string }): void };
        revoke?(token: string, done?: () => void): void;
      };
    };
  };
}

let loading: Promise<void> | null = null;

/** GIS 스크립트를 한 번만 넣는다 */
export function loadGis(): Promise<void> {
  if ((window as GisWindow).google?.accounts) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error('Google sign-in script failed to load'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * 토큰 공급자. 첫 get() 에서 팝업으로 동의를 받고, 만료 1분 전이거나 refresh() 면 다시 받는다.
 * 토큰은 이 클로저 안에만 있다 (localStorage·콘솔에 남기지 않음).
 */
export function createGoogleTokenProvider(clientId: string): TokenProvider & {
  signedIn(): boolean;
  signOut(): void;
  secretForRedaction(): string | null;
} {
  let token: string | null = null;
  let expiresAt = 0;

  const request = (prompt: string) =>
    new Promise<string>((resolve, reject) => {
      const g = (window as GisWindow).google;
      if (!g) return reject(new Error('Google sign-in is not loaded'));
      const client = g.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPE,
        callback: (r) => {
          if (!r.access_token)
            return reject(new Error(`Google sign-in failed (${r.error ?? 'no token'})`));
          token = r.access_token;
          expiresAt = Date.now() + (r.expires_in ?? 3600) * 1000;
          resolve(token);
        },
        error_callback: (e) => reject(new Error(`Google sign-in failed (${e.type})`)),
      });
      client.requestAccessToken({ prompt });
    });

  return {
    async get() {
      if (token && Date.now() < expiresAt - 60_000) return token;
      return request(token ? '' : 'consent');
    },
    refresh: () => request(''),
    signedIn: () => !!token && Date.now() < expiresAt,
    /** 오류 메시지에서 지우기 위한 용도로만 쓴다 (redact) */
    secretForRedaction: () => token,
    signOut() {
      const g = (window as GisWindow).google;
      if (token) g?.accounts.oauth2.revoke?.(token);
      token = null;
      expiresAt = 0;
    },
  };
}
