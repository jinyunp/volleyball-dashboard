// 데이터 경로는 이 파일 한 곳에서만 정한다.
// 개발 모드: /data-dev/ (npm run data:fixture 결과), 배포 빌드: /data/ (관리자 동기화 결과)

export const DATA_BASE = import.meta.env.DEV ? '/data-dev' : '/data';

/** index.json 은 항상 최신을 받는다 (cache: no-store) */
export const indexUrl = (): string => `${DATA_BASE}/index.json`;

/** 나머지는 index.generatedAt 을 버전으로 붙여 캐시한다 (docs/04 §2) */
const versioned = (path: string, v: string) => `${DATA_BASE}/${path}?v=${encodeURIComponent(v)}`;

export const competitionUrl = (id: string, v: string): string =>
  versioned(`competitions/${encodeURIComponent(id)}.json`, v);

/** 전술 시뮬레이션 즐겨찾기 (관리자가 반영). 자주 바뀌므로 항상 최신 (cache: no-store) */
export const simulationUrl = (): string => `${DATA_BASE}/simulation.json`;

/** 선수정보 시트에서 만든 이름표 (docs/04 §8). 항상 최신을 받는다 */
export const namesUrl = (): string => `${DATA_BASE}/names.json`;

export const matchUrl = (id: string, v: string): string =>
  versioned(`matches/${encodeURIComponent(id)}.json`, v);
