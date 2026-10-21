// 가공 JSON 불러오기. 화면에서 직접 fetch 하지 않고 이 함수와 queries.ts 의 훅을 쓴다.

export const SCHEMA_VERSION = 1;

/** 데이터 파일이 없음 (404). index.json 이 없으면 "데이터가 없습니다" 안내 */
export class DataNotFoundError extends Error {
  override name = 'DataNotFoundError';
}

/** schemaVersion 이 앱과 다름 → "관리자에게 전체 다시 만들기 요청" 안내 (app.schemaMismatch) */
export class SchemaMismatchError extends Error {
  override name = 'SchemaMismatchError';
}

export async function fetchJson<T extends { schemaVersion: number }>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 404) throw new DataNotFoundError(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);
  let body: T;
  try {
    body = (await res.json()) as T;
  } catch {
    // 개발 서버는 없는 파일에 index.html 을 돌려준다 → JSON 이 아니면 "없음"
    throw new DataNotFoundError(url);
  }
  if (body?.schemaVersion !== SCHEMA_VERSION) {
    throw new SchemaMismatchError(`${url}: schemaVersion ${String(body?.schemaVersion)}`);
  }
  return body;
}
