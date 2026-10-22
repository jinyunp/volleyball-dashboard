// M-4 팀 비교 박스스코어 (세트별/전체), M-9 선수 박스스코어 (두 팀 위아래).
// 각 팀 행은 그 팀 기준으로 필터를 적용한 랠리로 계산. 페이즈 필터는 공격 열에만.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { BoxScoreTable, type BoxRow } from '../../components/BoxScoreTable';
import { Card } from '../../components/Card';
import { Segmented } from '../../components/Segmented';
import { SIDES } from '../../engine/normalize';
import { playerBoxesInPhase, teamBoxesInPhase } from '../../engine/stats/computeStats';
import type { Side, SkillBox } from '../../engine/types';
import type { MatchView } from './useMatchView';
import styles from './match.module.css';

const ALL = 0;

export function TeamBoxCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  const { doc, filters } = view;
  const sets = doc.sets
    .map((s) => s.set)
    .filter((n) => !filters.sets?.length || filters.sets.includes(n));
  const [picked, setPicked] = useState(ALL);
  const set = sets.includes(picked) ? picked : ALL;

  const boxes = useMemo(() => {
    const out = {} as Record<Side, SkillBox>;
    for (const s of SIDES) {
      const rs = set === ALL ? view.rallies[s] : view.rallies[s].filter((r) => r.set === set);
      out[s] = teamBoxesInPhase(rs, set === ALL ? sets.length : 1, filters.phase)[s];
    }
    return out;
  }, [view.rallies, set, sets.length, filters.phase]);

  const rows: BoxRow[] = SIDES.map((s) => ({
    key: s,
    label: (
      <span className={styles.rowTeam}>
        <span className={styles.teamDot} data-side={s} aria-hidden="true" />
        {view.teamName(s)}
      </span>
    ),
    box: boxes[s],
  }));

  return (
    <Card
      title={t('card.teamBox.title')}
      k="card.teamBox"
      filtered={view.filtered}
      actions={
        <Segmented
          label={t('filter.set')}
          value={set}
          onChange={setPicked}
          options={[
            { value: ALL, label: t('filter.all') },
            ...sets.map((n) => ({ value: n, label: t('filter.setN', { n }) })),
          ]}
        />
      }
    >
      <BoxScoreTable rows={rows} firstCol={t('box.team')} />
    </Card>
  );
}

function PlayerTable({ view, side }: { view: MatchView; side: Side }) {
  const { t } = useTranslation();
  const { doc } = view;
  const rallies = view.rallies[side];
  const players = useMemo(
    () =>
      playerBoxesInPhase(
        {
          rallies,
          setsPlayed: doc.sets.length,
          teamCodes: { home: doc.meta.home.code, away: doc.meta.away.code },
          rosters: doc.rosters,
        },
        view.filters.phase,
      )[side],
    [rallies, view.filters.phase, doc, side],
  );
  const rows: BoxRow[] = players.map((p) => {
    const info = doc.rosters[side].find((r) => r.shirtNumber === p.shirtNumber);
    return {
      key: p.playerId,
      label: (
        <Link to={`/p/${encodeURIComponent(p.playerId)}`} className={styles.playerLink}>
          <span className={styles.shirt}>{p.shirtNumber}</span>
          {info?.name ?? `#${p.shirtNumber}`}
        </Link>
      ),
      box: p,
    };
  });
  return (
    <div className={styles.teamBlock} data-testid={`player-box-${side}`}>
      <h4 className={styles.teamHead}>
        <span className={styles.teamDot} data-side={side} aria-hidden="true" />
        {view.teamName(side)}
      </h4>
      <BoxScoreTable rows={rows} firstCol={t('nav.player')} showPoints />
    </div>
  );
}

export function PlayerBoxCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  return (
    <Card title={t('card.playerBox.title')} k="card.playerBox" filtered={view.filtered}>
      <div className={styles.stack}>
        {SIDES.map((s) => (
          <PlayerTable key={s} view={view} side={s} />
        ))}
      </div>
    </Card>
  );
}
