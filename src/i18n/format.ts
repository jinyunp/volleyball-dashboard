import type { TFunction } from 'i18next';
import type { Round } from '../engine/types';
import type { Language } from './index';

/** ISO 시각 → KST 표시 (헤더 "마지막 업데이트", C-7) */
export function formatKst(iso: string, lang: Language): string {
  return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-US', {
    timeZone: 'Asia/Seoul',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/** ISO 시각 → KST 날짜·시각 (경기 스코어보드) */
export function formatKstDateTime(iso: string, lang: Language): string {
  return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-US', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/** [홈, 원정] 점수 → "12:10" */
export const scoreText = (s: readonly [number, number]): string => `${s[0]}:${s[1]}`;

/** ISO 시각 → KST 월·일 (경기 목록) */
export function formatKstDay(iso: string, lang: Language): string {
  return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-US', {
    timeZone: 'Asia/Seoul',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

/**
 * 라운드 표시. short: 칩·표 (1R, 준PO …), long: 세로 탭 (1라운드, 준플레이오프 …)
 * 포스트시즌 이름은 round.<short|long>.<SPO|PO|CH>
 */
export function roundLabel(t: TFunction, r: Round, form: 'short' | 'long' = 'short'): string {
  if (typeof r === 'number')
    return t(form === 'short' ? 'filter.roundN' : 'matchNav.round', { n: r });
  return t(`round.${form}.${r}`);
}
