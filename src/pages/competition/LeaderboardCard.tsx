// T-4 선수 리더보드: 득점, 공격 성공률·효율, 에이스, 블로킹, 리시브 효율. 포지션(추정)·최소 시도 필터
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Card } from '../../components/Card';
import { InfoTip } from '../../components/InfoTip';
import { LabeledSelect, Segmented } from '../../components/Segmented';
import { StatValue } from '../../components/StatValue';
import {
  aggregatePlayers,
  leaderboard,
  PLAYER_METRICS,
  type PlayerMetric,
} from '../../engine/competition';
import type { Position } from '../../engine/types';
import type { CompetitionView } from './useCompetitionView';
import styles from './competition.module.css';
import { usePlayerDisplayName } from '../../i18n/playerName';

const TOP = 20;
/** 지표 → [라벨 키, 툴팁 키] */
const META: Record<PlayerMetric, [string, string]> = {
  points: ['metric.points', 'points'],
  attackKillPct: ['metric.attack.killPct', 'attack.killPct'],
  attackEff: ['metric.attack.eff', 'attack.eff'],
  aces: ['metric.serve.ace', 'serve.ace'],
  blocks: ['metric.block.point', 'block.point'],
  receptionEff: ['metric.reception.eff', 'reception.eff'],
};
const POSITIONS: Position[] = ['OH', 'OP', 'MB', 'S', 'L', 'UNKNOWN'];

export function LeaderboardCard({ view }: { view: CompetitionView }) {
  const { t } = useTranslation();
  const playerName = usePlayerDisplayName();
  const minId = useId();
  const [metric, setMetric] = useState<PlayerMetric>('points');
  const [position, setPosition] = useState<Position | ''>('');
  const [minInput, setMinInput] = useState<number | null>(null); // null = 지표 기본값
  const min = minInput ?? PLAYER_METRICS[metric].minDefault;

  const players = useMemo(
    () => aggregatePlayers(view.matches, view.canonical),
    [view.matches, view.canonical],
  );
  const rows = useMemo(
    () =>
      leaderboard(players, metric, {
        minAttempts: min,
        position: position || undefined,
        positionOf: (id) => view.player(id)?.position ?? 'UNKNOWN',
      }).slice(0, TOP),
    [players, metric, min, position, view],
  );
  const [label, help] = META[metric];
  const isPct = PLAYER_METRICS[metric].pct;

  return (
    <Card
      title={t('card.leaderboard.title')}
      k="card.leaderboard"
      description={t('leader.top', { n: TOP })}
    >
      <div className={styles.controls}>
        <Segmented
          label={t('card.leaderboard.title')}
          value={metric}
          onChange={(m) => {
            setMetric(m);
            setMinInput(null);
          }}
          options={(Object.keys(META) as PlayerMetric[]).map((m) => ({
            value: m,
            label: t(META[m][0]),
          }))}
        />
        <LabeledSelect
          label={t('filter.position')}
          value={position}
          onChange={(v) => setPosition(v as Position | '')}
          options={[
            { value: '', label: t('filter.all') },
            ...POSITIONS.map((p) => ({ value: p, label: t(`position.${p}`) })),
          ]}
        />
        <label htmlFor={minId} className={styles.minLabel}>
          {t('filter.minAttempts')}
          <input
            id={minId}
            type="number"
            min={0}
            step={5}
            value={min}
            className={styles.minInput}
            onChange={(e) => setMinInput(Math.max(0, Number(e.target.value) || 0))}
          />
        </label>
      </div>

      {rows.length === 0 ? (
        <p className={styles.empty}>{t('leader.empty')}</p>
      ) : (
        <div className={styles.scrollX}>
          <table className={styles.table} data-testid="leaderboard">
            <thead>
              <tr>
                <th className={styles.num}>{t('standings.rank')}</th>
                <th>{t('nav.player')}</th>
                <th>{t('box.team')}</th>
                <th>
                  <span className={styles.th}>
                    {t('leader.position')}
                    <InfoTip k="leader.position" />
                  </span>
                </th>
                <th className={styles.num}>
                  <span className={styles.th}>
                    {t(label)}
                    <InfoTip k={help} />
                  </span>
                </th>
                <th className={styles.num}>
                  <span className={styles.th}>
                    {t(metric === 'points' ? 'leader.sets' : 'leader.attempts')}
                    <InfoTip k={metric === 'points' ? 'leader.sets' : 'leader.attempts'} />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const info = view.player(r.player.playerId);
                return (
                  <tr key={r.player.playerId}>
                    <td className={styles.num}>{r.rank}</td>
                    <td>
                      <Link
                        to={`/p/${encodeURIComponent(r.player.playerId)}?c=${encodeURIComponent(view.doc.meta.id)}`}
                        className={styles.teamLink}
                      >
                        <span className={styles.shirt}>{r.player.shirtNumber}</span>
                        {info ? playerName(info) : r.player.playerId}
                      </Link>
                    </td>
                    <td>{view.teamName(r.player.team)}</td>
                    <td className={styles.muted}>{t(`position.${info?.position ?? 'UNKNOWN'}`)}</td>
                    <td className={`${styles.num} ${styles.bold}`}>
                      <StatValue value={r.value} pct={isPct} n={isPct ? r.attempts : undefined} />
                    </td>
                    <td className={styles.num}>{r.attempts}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
