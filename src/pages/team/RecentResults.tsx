// 최근 경기 승/패 그래프 (G-12, docs/06 §6.4): 위 = 승(빨강), 아래 = 패(회색), 막대 길이 = 세트 차
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { InfoTip } from '../../components/InfoTip';
import type { RecentForm } from '../../engine/team';
import { toAppLanguage } from '../../i18n';
import { formatKstDay, scoreText } from '../../i18n/format';
import styles from './recent.module.css';

/** 세트 차 최댓값 (3:0) */
const MAX_DIFF = 3;

const stateOf = (won: boolean | null) => {
  if (won === null) return 'none';
  return won ? 'won' : 'lost';
};

export function RecentResults({
  form,
  teamName,
}: {
  form: RecentForm;
  teamName: (code: string) => string;
}) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  return (
    <div className={styles.tile} data-testid="recent-results">
      <div className={styles.head}>
        {t('recent.title', { n: form.matches.length })}
        <InfoTip k="team.recent" />
        <strong className={styles.record}>
          {t('recent.record', { won: form.won, lost: form.lost })}
        </strong>
      </div>
      <ol className={styles.chart}>
        {form.matches.map((m) => {
          const state = stateOf(m.won);
          const size = `${(Math.min(Math.abs(m.diff), MAX_DIFF) / MAX_DIFF) * 100}%`;
          return (
            <li key={m.matchId} data-state={state}>
              <Link
                to={`/m/${encodeURIComponent(m.matchId)}`}
                className={styles.col}
                title={formatKstDay(m.date, lang)}
              >
                <span className={styles.up}>
                  {m.diff > 0 && <i className={styles.bar} style={{ height: size }} />}
                </span>
                <span className={styles.down}>
                  {m.diff < 0 && <i className={styles.bar} style={{ height: size }} />}
                </span>
                <span className={styles.result}>
                  {t(`recent.${state}`)} {scoreText(m.setsWon)}
                </span>
                <span className={styles.opp}>{teamName(m.opponent.code)}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
