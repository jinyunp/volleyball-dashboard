// M-1 스코어보드: 팀, 세트 스코어, 세트별 점수, 날짜, 전체득점 (필터와 무관)
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { MatchSummaryBars } from '../../components/MatchSummaryBars';
import { toAppLanguage } from '../../i18n';
import { formatKstDateTime } from '../../i18n/format';
import { useTeamDisplayName } from '../../i18n/teamName';
import { SIDES } from '../../engine/normalize';
import type { MatchDoc, Side } from '../../engine/types';
import styles from './match.module.css';

export function ScoreboardCard({ doc }: { doc: MatchDoc }) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const { meta } = doc;
  const display = useTeamDisplayName();
  const team = (s: Side) => (
    <div className={`${styles.sbTeam} ${s === 'away' ? styles.sbAway : ''}`}>
      <span className={styles.sbHead}>
        <span className={styles.teamDot} data-side={s} aria-hidden="true" />
        <span className={styles.sbName}>{display(meta[s].name)}</span>
      </span>
      <span className={styles.sbTotal}>
        <span className={styles.sbTotalLabel}>{t('summary.totalPoints')}</span>
        <strong data-testid={`total-${s}`}>{meta.summary[s].totalPoints}</strong>
      </span>
    </div>
  );

  return (
    <Card
      title={t('card.scoreboard.title')}
      k="card.scoreboard"
      description={formatKstDateTime(meta.date, lang)}
    >
      <div className={styles.sb}>
        {team(SIDES[0])}
        <div className={styles.sbSets} data-testid="sets-won">
          <span className={meta.setsWon[0] > meta.setsWon[1] ? styles.win : undefined}>
            {meta.setsWon[0]}
          </span>
          <span className={styles.colon}>:</span>
          <span className={meta.setsWon[1] > meta.setsWon[0] ? styles.win : undefined}>
            {meta.setsWon[1]}
          </span>
        </div>
        {team(SIDES[1])}
      </div>
      <ol className={styles.setChips} aria-label={t('match.setScores')}>
        {meta.setScores.map(([h, a], i) => (
          <li key={i}>
            <span className={styles.setNo}>{t('filter.setN', { n: i + 1 })}</span>
            <span className={h > a ? styles.win : undefined}>{h}</span>
            <span className={styles.colon}>:</span>
            <span className={a > h ? styles.win : undefined}>{a}</span>
          </li>
        ))}
      </ol>
      {/* 경기요약 visual (docs/06 §6.1): 대회 탭에서 옮겨 옴 */}
      <div className={styles.summary}>
        <MatchSummaryBars
          home={{ name: display(meta.home.name), values: meta.summary.home }}
          away={{ name: display(meta.away.name), values: meta.summary.away }}
        />
      </div>
    </Card>
  );
}
