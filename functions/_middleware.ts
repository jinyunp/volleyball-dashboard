// Cloudflare Pages 앞단 함수 (docs/02 §7). 모든 요청(정적 파일 포함)이 이 함수를 거친다.
// 1) Cloudflare Access 가 확인한 로그인 이메일 → 2) access/access.json + 고정 관리자로 역할 → 3) 경로 허용 여부.
// /api/me 는 화면이 메뉴를 고르도록 역할만 돌려준다. 비밀값 없음.
import accessDoc from '../access/access.json';
import { ACCESS_JWT } from '../src/config/access';
import { pathAllowed, roleOf, type AccessDoc, type Role } from '../src/access/rules';

interface Ctx {
  request: Request;
  next: () => Promise<Response>;
}

const doc = accessDoc as AccessDoc;

// ── Access JWT 검증 (ACCESS_JWT 를 채운 경우) ──────────────────────────────
type Jwk = JsonWebKey & { kid?: string };
let jwtCfg = ACCESS_JWT;
let certCache: { at: number; keys: Jwk[] } | null = null;

async function certs(): Promise<Jwk[]> {
  if (certCache && Date.now() - certCache.at < 3600_000) return certCache.keys;
  const res = await fetch(`https://${jwtCfg.teamDomain}/cdn-cgi/access/certs`);
  const body = (await res.json()) as { keys?: Jwk[] };
  certCache = { at: Date.now(), keys: body.keys ?? [] };
  return certCache.keys;
}

const b64url = (s: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

async function verifiedEmail(jwt: string): Promise<string | null> {
  const [h, p, sig] = jwt.split('.');
  if (!h || !p || !sig) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64url(h))) as {
      kid?: string;
      alg?: string;
    };
    if (header.alg !== 'RS256') return null;
    const jwk = (await certs()).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      b64url(sig),
      new TextEncoder().encode(`${h}.${p}`),
    );
    if (!ok) return null;
    const claims = JSON.parse(new TextDecoder().decode(b64url(p))) as {
      email?: string;
      iss?: string;
      aud?: string | string[];
      exp?: number;
    };
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== `https://${jwtCfg.teamDomain}`) return null;
    if (!aud.includes(jwtCfg.aud)) return null;
    if (!claims.exp || claims.exp * 1000 < Date.now()) return null;
    return claims.email ?? null;
  } catch {
    return null;
  }
}

async function loginEmail(req: Request): Promise<string | null> {
  if (jwtCfg.teamDomain && jwtCfg.aud) {
    const jwt = req.headers.get('Cf-Access-Jwt-Assertion');
    return jwt ? verifiedEmail(jwt) : null;
  }
  return req.headers.get('Cf-Access-Authenticated-User-Email');
}

// ── 응답 ────────────────────────────────────────────────────────────────
const noStore = { 'Cache-Control': 'no-store' };

function deniedPage(listed: boolean): Response {
  // 화면 앱 밖(서버 응답)이라 i18n 대신 두 언어를 함께 쓴다
  const ko = listed
    ? '이 화면을 볼 권한이 없습니다.'
    : '등록되지 않은 이메일입니다. 분석관에게 권한관리 시트 등록을 요청하세요.';
  const en = listed
    ? 'You do not have access to this page.'
    : 'This email is not registered. Ask the analyst to add you to the access sheet.';
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>403</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 16px;line-height:1.6;color:#1b1f24;background:#fff}@media(prefers-color-scheme:dark){body{color:#e6e8eb;background:#14171a}a{color:#7db4ff}}</style></head>
<body><h1>🔒 403</h1><p>${ko}<br>${en}</p><p>${listed ? '<a href="/">홈 / Home</a> · ' : ''}<a href="/cdn-cgi/access/logout">다른 이메일로 로그인 / Sign in with another email</a></p></body></html>`;
  return new Response(html, {
    status: 403,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...noStore },
  });
}

/** 테스트용: JWT 설정을 바꿔 끼운다 (빈 값 = 이메일 헤더 모드) */
export function setJwtConfigForTest(cfg: { teamDomain: string; aud: string }): void {
  jwtCfg = cfg;
  certCache = null;
}

export const onRequest = async ({ request, next }: Ctx): Promise<Response> => {
  const url = new URL(request.url);
  const email = await loginEmail(request);
  const role: Role | null = await roleOf(doc, email);

  if (url.pathname === '/api/me') {
    return new Response(JSON.stringify({ role }), {
      status: role ? 200 : 403,
      headers: { 'Content-Type': 'application/json', ...noStore },
    });
  }
  if (!role) return deniedPage(false);
  if (!pathAllowed(url.pathname, role)) return deniedPage(true);
  return next();
};
