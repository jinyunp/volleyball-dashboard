// 날짜: 경기 ID·기간 필터는 KST 기준 (docs/04 §3)
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** ISO 시각 → KST 기준 yyyymmdd */
export function kstDate(iso: string): string {
  return new Date(Date.parse(iso) + KST_OFFSET_MS).toISOString().slice(0, 10).replace(/-/g, '');
}
