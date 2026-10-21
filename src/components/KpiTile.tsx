// KPI 타일 (G-1, P-1): 라벨 + ⓘ, 큰 값, 근거(분자/분모), 대회 평균 대비 ▲▼ (아이콘 + 문구, 색만으로 전달하지 않음)
import { useTranslation } from 'react-i18next';
import { r1 } from '../engine/round';
import { formatStat } from './format';
import { InfoTip } from './InfoTip';
import { StatValue } from './StatValue';
import styles from './KpiTile.module.css';

export interface KpiTileProps {
  label: string;
  /** 툴팁 키 (help.<k>.*) */
  k: string;
  value: number | null;
  pct?: boolean;
  /** 시도 수 (표본 부족 표시) */
  n?: number;
  /** 근거 문구 (예: "44/97") */
  detail?: string;
  /** 대회 평균. 주면 ▲▼ 비교 */
  avg?: number | null;
  lowerIsBetter?: boolean;
}

export function KpiTile({
  label,
  k,
  value,
  pct = true,
  n,
  detail,
  avg,
  lowerIsBetter,
}: KpiTileProps) {
  const { t } = useTranslation();
  const hasAvg = avg !== undefined && avg !== null && value !== null;
  const diff = hasAvg ? r1(value! - avg!) : 0;
  const good = lowerIsBetter ? diff < 0 : diff > 0;
  const state = !hasAvg ? null : diff === 0 ? 'same' : diff > 0 ? 'above' : 'below';

  return (
    <div className={styles.tile}>
      <div className={styles.label}>
        {label}
        <InfoTip k={k} />
      </div>
      <div className={styles.value}>
        <StatValue value={value} pct={pct} n={n} />
        {pct && value !== null && <span className={styles.unit}>%</span>}
      </div>
      {detail && <div className={styles.detail}>{detail}</div>}
      {state && (
        <div className={styles.cmp} data-good={state === 'same' ? undefined : String(good)}>
          <span aria-hidden="true">{state === 'above' ? '▲' : state === 'below' ? '▼' : '='}</span>{' '}
          <span className="sr-only">{t(`team.${state}`)} </span>
          {diff > 0 ? '+' : ''}
          {formatStat(diff, pct)} · {t('team.vsAvg', { v: formatStat(avg!, pct) })}
        </div>
      )}
    </div>
  );
}

export function KpiRow({ children }: { children: React.ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}
