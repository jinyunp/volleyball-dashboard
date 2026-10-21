// 지표 값 표시 (docs/05 §0, docs/06 §1): null → "–", 표본 부족(n < 5) → 옅은 색 + "표본 부족 (n=…)"
import { useTranslation } from 'react-i18next';
import { formatStat, SMALL_SAMPLE } from './format';
import styles from './StatValue.module.css';

export function StatValue({
  value,
  n,
  pct = false,
  unit,
}: {
  value: number | null | undefined;
  /** 시도 수. 주면 표본 부족 판정 */
  n?: number;
  /** 비율 값 (소수 1자리 고정) */
  pct?: boolean;
  /** 값 뒤에 붙일 단위 (예: "%") */
  unit?: string;
}) {
  const { t } = useTranslation();
  const small = n !== undefined && n < SMALL_SAMPLE && value !== null && value !== undefined;
  const text = formatStat(value, pct);
  return (
    <span
      className={`${styles.value} ${small ? styles.small : ''}`}
      title={small ? t('app.sampleTooSmall', { n }) : undefined}
    >
      {text}
      {unit && text !== '–' ? unit : null}
    </span>
  );
}
