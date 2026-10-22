// M-5 득점 원천: 공격·블로킹·서브·상대범실 비율 (팀별 100% 누적 가로 막대 + 숫자)
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { SIDES } from '../../engine/normalize';
import { pct } from '../../engine/round';
import { pointSources } from '../../engine/stats/pointSources';
import type { PointSource } from '../../engine/types';
import { formatStat } from '../../components/format';
import type { MatchView } from './useMatchView';
import styles from './match.module.css';

const SOURCES: { key: PointSource; label: string }[] = [
  { key: 'attack', label: 'summary.attackPoints' },
  { key: 'block', label: 'summary.blockPoints' },
  { key: 'serve', label: 'summary.servePoints' },
  { key: 'opponentError', label: 'summary.opponentErrors' },
];

export function PointSourcesCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  // 각 팀은 그 팀 기준으로 필터한 랠리에서
  const src = useMemo(
    () => ({
      home: pointSources(view.rallies.home).home,
      away: pointSources(view.rallies.away).away,
    }),
    [view.rallies],
  );

  return (
    <Card
      title={t('card.pointSources.title')}
      k="card.pointSources"
      span={4}
      filtered={view.filtered}
      phaseNotApplied={!!view.filters.phase}
    >
      <div className={styles.psList}>
        {SIDES.map((s) => {
          const total = SOURCES.reduce((a, x) => a + src[s][x.key], 0);
          return (
            <div key={s} className={styles.psTeam}>
              <div className={styles.psHead}>
                <span className={styles.teamDot} data-side={s} aria-hidden="true" />
                <strong>{view.teamName(s)}</strong>
                <span className={styles.psTotal}>
                  {t('summary.totalPoints')} {total}
                </span>
              </div>
              <div className={styles.psBar}>
                {SOURCES.map((x) => {
                  const v = src[s][x.key];
                  const share = pct(v, total);
                  if (!v) return null;
                  const tip = `${t(x.label)} ${v} (${formatStat(share, true)}%)`;
                  return (
                    <span
                      key={x.key}
                      className={styles.psSeg}
                      data-src={x.key}
                      style={{ width: `${share}%` }}
                      title={tip}
                    >
                      {share !== null && share >= 9 ? v : ''}
                    </span>
                  );
                })}
              </div>
              <ul className={styles.psLegend}>
                {SOURCES.map((x) => (
                  <li key={x.key}>
                    <span className={styles.psSwatch} data-src={x.key} aria-hidden="true" />
                    {t(x.label)} <strong>{src[s][x.key]}</strong>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
