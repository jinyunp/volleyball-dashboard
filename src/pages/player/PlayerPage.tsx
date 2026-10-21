// 선수 화면 /p/:playerId?c=:competitionId (docs/01 §5 P-1~P-4, docs/06 §6.5)
// 포지션은 src/config/positions.ts 임시 매핑 → "포지션(추정)" 배지, 다른 포지션 뷰로 바꿔 볼 수 있다 (?view=)
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Grid } from '../../components/Card';
import { FilterBar } from '../../components/FilterBar';
import { PAGE_FILTERS } from '../../components/filterConfig';
import { KpiRow, KpiTile } from '../../components/KpiTile';
import { LabeledSelect } from '../../components/Segmented';
import { POSITION_IS_ESTIMATED } from '../../config/positions';
import { useIndex } from '../../data/queries';
import { setterDistribution } from '../../engine/analysis/setterDistribution';
import { hasRallyFilter, rallyAttacksInPhase } from '../../engine/filters';
import { FOCUS, playerSummary } from '../../engine/team';
import type { DataIndex, PlayerMeta, Position, TeamMeta } from '../../engine/types';
import { useFilters } from '../../state/filterStore';
import { PageShell } from '../PageShell';
import { ALL_SCOPE, useOrientedMatches, useTeamScope } from '../team/scope';
import { SetterContextCard, SetterRotationCard } from '../team/SetterCards';
import styles from '../team/team.module.css';
import {
  AttackMapCard,
  BlockersCard,
  CombosCard,
  PlayerTrendCard,
  QuickCard,
  ReceptionCourtCard,
  ServeLandingCard,
  SetterCallsCard,
} from './PlayerCards';

const VIEWS: Exclude<Position, 'UNKNOWN'>[] = ['OH', 'OP', 'MB', 'S', 'L'];

export default function PlayerPage() {
  const { t } = useTranslation();
  const { playerId } = useParams();
  const index = useIndex();
  if (!index.data) {
    return (
      <PageShell title={t('nav.player')}>
        {index.error ? t('app.noData') : t('app.loading')}
      </PageShell>
    );
  }
  const team = playerId
    ? index.data.teams.find((x) => x.players.some((p) => p.id === playerId))
    : undefined;
  const info = team?.players.find((p) => p.id === playerId);
  return <PlayerBody index={index.data} team={team} info={info} missing={!!playerId && !info} />;
}

function PlayerPicker({
  index,
  team,
  info,
}: {
  index: DataIndex;
  team?: TeamMeta;
  info?: PlayerMeta;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const teams = [...index.teams].sort((a, b) => a.name.localeCompare(b.name));
  const go = (id: string) => void navigate(`/p/${encodeURIComponent(id)}${search}`);
  return (
    <>
      <LabeledSelect
        label={t('team.pick')}
        value={team?.code ?? ''}
        onChange={(code) => {
          const tm = index.teams.find((x) => x.code === code);
          if (tm?.players[0]) go(tm.players[0].id);
        }}
        options={[
          ...(team ? [] : [{ value: '', label: '–' }]),
          ...teams.map((x) => ({ value: x.code, label: x.name })),
        ]}
      />
      {team && (
        <LabeledSelect
          label={t('player.pick')}
          value={info?.id ?? ''}
          onChange={go}
          options={team.players.map((p) => ({ value: p.id, label: `#${p.shirtNumber} ${p.name}` }))}
        />
      )}
    </>
  );
}

function PlayerBody({
  index,
  team,
  info,
  missing,
}: {
  index: DataIndex;
  team?: TeamMeta;
  info?: PlayerMeta;
  missing: boolean;
}) {
  const { t } = useTranslation();
  if (!team || !info) {
    return (
      <div className={styles.page}>
        <h1 className="sr-only">{t('nav.player')}</h1>
        <div className={styles.toolbar}>
          <PlayerPicker index={index} team={team} />
        </div>
        <p className={styles.empty}>{missing ? t('player.notFound') : t('player.choose')}</p>
      </div>
    );
  }
  return <PlayerView index={index} team={team} info={info} />;
}

function PlayerView({ index, team, info }: { index: DataIndex; team: TeamMeta; info: PlayerMeta }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const filters = useFilters();
  const scope = useTeamScope(index, team, filters);
  const loaded = useOrientedMatches(scope);
  const filtered = hasRallyFilter(filters);

  const estimated: Exclude<Position, 'UNKNOWN'> =
    info.position === 'UNKNOWN' ? 'OH' : info.position;
  const viewParam = params.get('view') as Position | null;
  const view =
    viewParam && (VIEWS as string[]).includes(viewParam)
      ? (viewParam as (typeof VIEWS)[number])
      : estimated;
  const setView = (v: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === estimated) next.delete('view');
        else next.set('view', v);
        return next;
      },
      { replace: true },
    );

  const summary = useMemo(() => {
    if (!loaded.matches) return null;
    const entries = loaded.matches.flatMap((m) => {
      const me = m.rosters.home.find((p) => p.id === info.id);
      return me ? [{ match: m, shirt: me.shirtNumber }] : [];
    });
    return playerSummary(entries, info.id, filters);
  }, [loaded.matches, info.id, filters]);
  const attackRallies = useMemo(
    () => (summary ? rallyAttacksInPhase(summary.rallies, filters.phase) : []),
    [summary, filters.phase],
  );
  const setter = useMemo(
    () => (summary ? setterDistribution(summary.rallies, { player: FOCUS }).home : null),
    [summary],
  );

  const b = summary?.box;
  const pos = summary &&
    b && { rallies: summary.rallies, attackRallies, box: b, filtered, phase: !!filters.phase };

  return (
    <div className={styles.page}>
      <h1 className="sr-only">{`#${info.shirtNumber} ${info.name}`}</h1>
      <div className={styles.toolbar}>
        <PlayerPicker index={index} team={team} info={info} />
        <span className={styles.badge} data-testid="position-badge">
          {t(`position.${info.position}`)}
          {POSITION_IS_ESTIMATED && ` (${t('app.estimated')})`}
        </span>
        <LabeledSelect
          label={t('player.view')}
          value={view}
          onChange={setView}
          options={VIEWS.map((v) => ({ value: v, label: t(`position.${v}`) }))}
        />
        <LabeledSelect
          label={t('team.scope')}
          value={scope.scope}
          onChange={scope.setScope}
          options={[
            ...scope.competitions.map((c) => ({ value: c.id, label: c.name })),
            { value: ALL_SCOPE, label: t('team.allCompetitions') },
          ]}
        />
        <FilterBar show={PAGE_FILTERS.player} opponents={scope.opponents} />
      </div>

      {scope.metas.length === 0 ? (
        <p className={styles.empty}>{t('team.noMatches')}</p>
      ) : !summary || !b || !pos || !setter ? (
        <p className={styles.empty}>
          {t('team.loadingMatches', { done: loaded.loaded, total: loaded.total })}
        </p>
      ) : (
        <>
          <p className={styles.meta}>
            {team.name} · {t('team.matches', { n: summary.matches })} ·{' '}
            {t('comp.setsN', { n: summary.sets })}
          </p>
          <KpiRow>
            <KpiTile label={t('metric.points')} k="points" value={b.points} pct={false} />
            <KpiTile
              label={t('metric.attack.killPct')}
              k="attack.killPct"
              value={b.attack.killPct}
              n={b.attack.n}
              detail={`${b.attack.kill}/${b.attack.n}`}
            />
            <KpiTile
              label={t('metric.attack.eff')}
              k="attack.eff"
              value={b.attack.eff}
              n={b.attack.n}
            />
            <KpiTile
              label={t('metric.reception.positivePct')}
              k="reception.positivePct"
              value={b.reception.positivePct}
              n={b.reception.n}
              detail={`${b.reception.positive}/${b.reception.n}`}
            />
            <KpiTile
              label={t('metric.serve.ace')}
              k="serve.ace"
              value={b.serve.ace}
              pct={false}
              detail={`${t('metric.serve.n')} ${b.serve.n}`}
            />
            <KpiTile
              label={t('metric.serve.err')}
              k="serve.err"
              value={b.serve.err}
              pct={false}
              detail={`${t('metric.serve.n')} ${b.serve.n}`}
            />
            <KpiTile
              label={t('metric.block.point')}
              k="block.point"
              value={b.block.point}
              pct={false}
            />
          </KpiRow>
          <Grid>
            <PlayerTrendCard summary={summary} filtered={filtered} />
            {(view === 'OH' || view === 'OP') && (
              <>
                <AttackMapCard {...pos} />
                <BlockersCard {...pos} />
                <CombosCard {...pos} />
                {view === 'OH' && <ReceptionCourtCard {...pos} />}
              </>
            )}
            {view === 'MB' && (
              <>
                <QuickCard {...pos} />
                <AttackMapCard {...pos} />
              </>
            )}
            {view === 'S' && (
              <>
                <SetterContextCard
                  dist={setter}
                  k="card.setterChoice"
                  titleKey="card.setterChoice.title"
                  span={8}
                  filtered={filtered}
                />
                <SetterCallsCard {...pos} />
                <SetterRotationCard dist={setter} span={12} filtered={filtered} />
              </>
            )}
            {view === 'L' && <ReceptionCourtCard {...pos} />}
            <ServeLandingCard {...pos} />
          </Grid>
        </>
      )}
    </div>
  );
}
