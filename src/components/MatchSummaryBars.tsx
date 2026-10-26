// 경기요약 visual (docs/06 §6.1, reference/match-summary-reference.png)
//   맨 위: 팀 이름과 전체득점, 가운데 "전체득점". 각 행: 가운데 라벨, 양옆 값, 바깥쪽으로 자라는 막대.
//   막대 범위 0~100 고정 (값 100 = 막대 끝, 넘으면 끝까지). 이긴 쪽 값 굵게, 단 범실 행은 적은 쪽이 굵게.
import { useTranslation } from 'react-i18next';
import type { MatchSummaryVisual } from '../engine/types';
import { formatStat } from './format';
import { InfoTip } from './InfoTip';
import styles from './MatchSummaryBars.module.css';

type RowKey = Exclude<keyof MatchSummaryVisual, 'totalPoints'>;
const ROWS: { key: RowKey; pct?: boolean; lowerIsBetter?: boolean }[] = [
  { key: 'attackKillPct', pct: true },
  { key: 'attackPoints' },
  { key: 'blockPoints' },
  { key: 'servePoints' },
  { key: 'opponentErrors' },
  { key: 'digSuccess' },
  { key: 'receptionPositive' },
  { key: 'setAssists' },
  { key: 'errors', lowerIsBetter: true },
];

export interface MatchSummaryBarsProps {
  home: { name: string; values: MatchSummaryVisual };
  away: { name: string; values: MatchSummaryVisual };
}

/** 막대 길이: 0~100 범위 고정 */
const BAR_MAX = 100;
const barWidth = (v: number | null) =>
  v && v > 0 ? `${(Math.min(v, BAR_MAX) / BAR_MAX) * 100}%` : '0%';

/** 굵게 표시할 쪽: 더 좋은 쪽 (같으면 없음) */
function better(h: number | null, a: number | null, lowerIsBetter = false): 'home' | 'away' | null {
  if (h === null || a === null || h === a) return null;
  return h > a !== lowerIsBetter ? 'home' : 'away';
}

export function MatchSummaryBars({ home, away }: MatchSummaryBarsProps) {
  const { t } = useTranslation();
  const totalWin = better(home.values.totalPoints, away.values.totalPoints);

  return (
    <div className={styles.root}>
      <div className={styles.head}>
        <span className={`${styles.team} ${styles.left}`}>{home.name}</span>
        <span
          className={`${styles.total} ${totalWin === 'home' ? styles.bold : ''}`}
          data-testid="summary-total-home"
        >
          {home.values.totalPoints}
        </span>
        <span className={styles.headLabel}>
          {t('summary.totalPoints')}
          <InfoTip k="summary.totalPoints" />
        </span>
        <span
          className={`${styles.total} ${totalWin === 'away' ? styles.bold : ''}`}
          data-testid="summary-total-away"
        >
          {away.values.totalPoints}
        </span>
        <span className={`${styles.team} ${styles.right}`}>{away.name}</span>
      </div>

      {ROWS.map((r) => {
        const h = home.values[r.key];
        const a = away.values[r.key];
        const win = better(h, a, r.lowerIsBetter);
        return (
          <div key={r.key} className={styles.row} data-key={r.key}>
            <span className={styles.track} aria-hidden="true">
              <span className={`${styles.bar} ${styles.barHome}`} style={{ width: barWidth(h) }} />
            </span>
            <span
              className={`${styles.value} ${styles.valueLeft} ${win === 'home' ? styles.bold : ''}`}
            >
              {formatStat(h, r.pct)}
            </span>
            <span className={styles.label}>
              {t(`summary.${r.key}`)}
              <InfoTip k={`summary.${r.key}`} />
            </span>
            <span className={`${styles.value} ${win === 'away' ? styles.bold : ''}`}>
              {formatStat(a, r.pct)}
            </span>
            <span className={`${styles.track} ${styles.trackRight}`} aria-hidden="true">
              <span className={`${styles.bar} ${styles.barAway}`} style={{ width: barWidth(a) }} />
            </span>
          </div>
        );
      })}
    </div>
  );
}
