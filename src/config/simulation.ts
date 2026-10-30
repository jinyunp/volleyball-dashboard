// 전술 시뮬레이션 설정 (docs/06 §6.7). 대상 팀과 플레이 종류 목록은 이 파일 한 곳에만 둔다.
//   종류 코드의 표시 이름은 i18n sim.serveType.* / sim.attackType.* / sim.setType.* / sim.shot.*

/** 선수 명단을 가져올 팀 (index.json 팀 이름, 대문자 비교) */
export const SIM_TEAM_NAME = 'HYUNDAI';

/** 상대 서브 종류 */
export const SERVE_TYPES = ['jump', 'jumpFloat', 'float'] as const;
/** 상대 공격 종류 */
export const ATTACK_TYPES = ['open', 'quick', 'slide', 'back', 'pipe'] as const;
/** 우리 세트 종류 */
export const SET_TYPES = ['high', 'quickA', 'quickB', 'quickC', 'back', 'pipe', 'slide'] as const;
/** 우리 공격 종류 */
export const ATTACK_SHOTS = ['cross', 'line', 'tip', 'tool', 'roll'] as const;

/** 상대 서브 위치 (엔드라인 밖, src/config/court.ts SERVE_START_X 의 구역) */
export const SERVE_FROM_ZONES = [5, 7, 6, 9, 1] as const;
/** 상대 공격 위치: 전위 4·3·2, 후위 5·6(파이프)·1 */
export const ATTACK_FROM_ZONES = [4, 3, 2, 5, 6, 1] as const;

/** 재생: ① 서브·공격 ② 리시브·디그 ③ 세트 ④ 공격, 구간마다 1초. 선수 이동은 처음 1.5초 */
export const SIM_PHASES = 4;
export const SIM_MOVE_SECONDS = 1.5;
/** 예전 버전(개인 저장)의 즐겨찾기 키. 관리자 초안으로 옮긴 뒤 지운다 */
export const SIM_FAVORITES_KEY = 'vd.sim.favorites.v1';

export type ServeType = (typeof SERVE_TYPES)[number];
export type AttackType = (typeof ATTACK_TYPES)[number];
export type SetType = (typeof SET_TYPES)[number];
export type AttackShot = (typeof ATTACK_SHOTS)[number];
