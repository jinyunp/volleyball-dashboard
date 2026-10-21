// 관리자 동기화의 네트워크 호출은 모두 이 래퍼를 거친다 (Vitest 에서 Transport 를 목으로 바꿔 끼운다).
// 비밀값(토큰)은 헤더에만 싣고, 오류 메시지에는 메서드·경로·상태 코드만 남긴다 (CLAUDE.md 6).

export type Transport = (url: string, init: RequestInit) => Promise<Response>;
export type Sleep = (ms: number) => Promise<void>;

export const defaultTransport: Transport = (url, init) => fetch(url, init);
export const defaultSleep: Sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 문자열에서 비밀값을 지운다 (오류 메시지·화면 표시용 마지막 방어선) */
export function redact(text: string, secrets: (string | null | undefined)[]): string {
  let out = text;
  for (const s of secrets) {
    if (s && s.length >= 6) out = out.split(s).join('***');
  }
  // 형태로 알아볼 수 있는 토큰도 지운다
  return out
    .replace(/github_pat_[A-Za-z0-9_]+/g, '***')
    .replace(/gh[pousr]_[A-Za-z0-9]{20,}/g, '***')
    .replace(/ya29\.[A-Za-z0-9._-]+/g, '***')
    .replace(/Bearer\s+\S+/gi, 'Bearer ***');
}

/** 쿼리·프래그먼트를 뗀 경로 (오류 메시지용) */
function pathOf(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  } catch {
    return url.split('?')[0]!.split('#')[0]!;
  }
}

export class HttpError extends Error {
  override name = 'HttpError';
  constructor(
    readonly status: number,
    readonly method: string,
    readonly path: string,
    /** API 가 준 짧은 사유 (예: rateLimitExceeded, Not Found). 비밀값은 지운 뒤 */
    readonly reason: string,
  ) {
    super(`${method} ${path} → ${status}${reason ? ` (${reason})` : ''}`);
  }
}

/** 오류 응답 본문에서 짧은 사유만 뽑는다 (Google: error.errors[0].reason / GitHub: message) */
async function reasonOf(res: Response): Promise<string> {
  try {
    const body = (await res.clone().json()) as {
      message?: string;
      error?: { message?: string; errors?: { reason?: string }[] };
    };
    return (body.error?.errors?.[0]?.reason ?? body.error?.message ?? body.message ?? '').slice(
      0,
      120,
    );
  } catch {
    return '';
  }
}

export interface Http {
  /** 2xx 가 아니면 HttpError */
  request(url: string, init?: RequestInit): Promise<Response>;
  sleep: Sleep;
}

export function createHttp(opts: {
  transport?: Transport;
  sleep?: Sleep;
  /** 오류 메시지에서 지울 값 (호출할 때마다 최신 토큰을 돌려준다) */
  secrets?: () => (string | null | undefined)[];
}): Http {
  const transport = opts.transport ?? defaultTransport;
  const secrets = opts.secrets ?? (() => []);
  return {
    sleep: opts.sleep ?? defaultSleep,
    async request(url, init = {}) {
      const method = (init.method ?? 'GET').toUpperCase();
      let res: Response;
      try {
        res = await transport(url, init);
      } catch (e) {
        // 네트워크 오류 메시지에도 비밀값이 섞이지 않게
        throw new HttpError(
          0,
          method,
          pathOf(url),
          redact(String((e as Error)?.message ?? e), secrets()),
        );
      }
      if (!res.ok) {
        throw new HttpError(
          res.status,
          method,
          pathOf(url),
          redact(await reasonOf(res), secrets()),
        );
      }
      return res;
    },
  };
}

/** 동시 실행 제한 (다운로드 4개 등). 결과는 입력 순서대로 */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, i: number) => Promise<R>,
  onDone?: (done: number, total: number) => void,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!, i);
      done++;
      onDone?.(done, items.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
