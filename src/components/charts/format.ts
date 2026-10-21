// 차트 호버 문구 (C-5): 값 + 시도 수를 함께. 예: "P3 · 사이드아웃% 60.0% (9/15)"
import { formatStat } from '../format';

export function ratioTip(
  head: string,
  metric: string,
  r: { won: number; n: number; pct: number | null },
): string {
  return `${head} · ${metric} ${formatStat(r.pct, true)}${r.pct === null ? '' : '%'} (${r.won}/${r.n})`;
}

export function countTip(head: string, metric: string, value: number | null, n: number): string {
  return `${head} · ${metric} ${formatStat(value, true)}${value === null ? '' : '%'} (n=${n})`;
}
