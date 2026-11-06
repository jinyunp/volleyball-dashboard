// 팀 국문 이름 — 추정값 (원본 vsm 에는 영문 팀 이름만 있다). Drive '선수정보' 시트 '팀목록' 탭(names.json)이 우선이고 이 표는 그 다음이다 (docs/04).
//   키 = 원본 팀 이름(대문자, 공백 정리). 같은 팀 묶기(docs/04 §5)도 이름을 쓰므로 시즌마다 코드가 바뀌어도 맞는다.
//   표에 없으면 원본 이름을 그대로 쓴다. 틀린 이름은 여기서 고친다.

export const TEAM_NAMES_KO: Record<string, string> = {
  // V리그
  HYUNDAI: '현대캐피탈',
  KB: 'KB손해보험',
  KEPCO: '한국전력',
  'KOREAN AIR': '대한항공',
  OK: 'OK저축은행',
  SAMSUNG: '삼성화재',
  WOORI: '우리카드',
  // 대학·해외 팀
  'HANYANG UNIV.': '한양대',
  'JT THUNDERS HIROSHIMA': 'JT 썬더스 히로시마',
  'NAGOYA WOLFDOGS': '나고야 울프독스',
  'SKAI BLAZERS': '사카이 블레이저스',
  TIANJIN: '톈진',
  'TORAY ARROWS 2026-27': '도레이 애로우즈',
};

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toUpperCase();

/** 국문 팀 이름 (없으면 원본 이름) */
export function teamNameKo(name: string): string {
  return TEAM_NAMES_KO[key(name)] ?? name;
}
