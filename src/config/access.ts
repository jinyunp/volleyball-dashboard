// 접근 권한 설정 (docs/02 §7). Drive 의 '권한관리' 구글 시트 '구분' 열 → 역할.
// 이 파일 한 곳에서만 바꾼다. 사이트 앞단 함수(functions/_middleware.ts)도 이 파일을 쓴다.

/** admin: 전체 + /admin + 시뮬레이션 편집 · member: 전체 열람 · external: 시뮬레이션 제외 열람 */
export type Role = 'admin' | 'member' | 'external';

/** 시트에서 찾을 파일 이름 (관리자 설정에 시트 ID 가 없을 때) */
export const ACCESS_SHEET_NAME = '권한관리';

/** 시트 머리글 (첫 행). 열 순서가 바뀌어도 이름으로 찾는다 */
export const ACCESS_COLUMNS = { name: '이름', email: '이메일', role: '구분' } as const;

/** '구분' 값 → 역할. 공백은 무시하고 비교한다 */
export const ROLE_LABELS: Record<string, Role> = {
  관리자: 'admin',
  코칭스텝: 'member',
  코칭스태프: 'member',
  선수: 'member',
  외부: 'external',
};

/**
 * 고정 관리자 (시트 내용과 상관없이 항상 관리자). 시트가 비거나 실수로 지워져도 /admin 에 들어갈 수 있게.
 * 값 = sha256(소문자 이메일) hex. 저장소에 이메일을 그대로 남기지 않는다.
 * 새로 만들기: node -e "console.log(require('crypto').createHash('sha256').update('메일'.toLowerCase()).digest('hex'))"
 */
export const FIXED_ADMIN_HASHES: readonly string[] = [
  '9e54c1ac28a0fa385976f8083414294fb12af61c3718e4f0dc7849284bab1443', // 관리자 1 (jinyoon.park@…)
  '7b310b6ef812f0b5c0b675ea169bf82b38842f8b047194c1ebf43be57a7b3525', // 관리자 2 (chaeboongkim@…)
];

/** 목록에 없는 '구분' 값은 가장 좁은 열람 권한으로 (관리자 화면에 경고) */
export const FALLBACK_ROLE: Role = 'external';

/**
 * Cloudflare Access 로그인 토큰(JWT) 검증용 값 (공개되어도 되는 값).
 * 둘 다 채우면 앞단 함수가 서명·발급자·대상을 검증한다. 비어 있으면 Access 가 붙인 이메일 헤더를 믿는다.
 * teamDomain 예: 'myteam.cloudflareaccess.com' · aud: Access 애플리케이션 개요의 "애플리케이션 대상(AUD) 태그"
 */
export const ACCESS_JWT: { teamDomain: string; aud: string } = {
  teamDomain: 'weathered-math-8586.cloudflareaccess.com',
  aud: '0cf2df56e98462f4b957001f06fcd5d283f0a0ff9f739df7a90d7af5dd77a756',
};
