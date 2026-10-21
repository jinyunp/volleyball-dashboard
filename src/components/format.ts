// 화면 표시용 형식 함수 (컴포넌트 파일과 분리: react-refresh)
import type { DataWarning } from '../engine/types';

export const SMALL_SAMPLE = 5;

/** 값 → 문자열. 비율(%)은 소수 1자리로 맞춘다 */
export function formatStat(value: number | null | undefined, pct = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–';
  return pct ? value.toFixed(1) : String(value);
}

/** 엔진 경고의 detail → 문구 변수. MATCH_INCOMPLETE 는 setsWon 을 home/away 로 */
export function warningValues(w: DataWarning): Record<string, unknown> {
  const d = w.detail ?? {};
  if (w.code === 'MATCH_INCOMPLETE') {
    const [home, away] = (d.setsWon as [number, number] | undefined) ?? [0, 0];
    return { sets: d.sets, home, away };
  }
  return d;
}
