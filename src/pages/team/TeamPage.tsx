// 팀 화면 /t/:teamCode?c=:competitionId (docs/01 §5 G-1~G-5, docs/06 §6.4). 여러 경기 누적, 분석 팀 = home 으로 돌려 계산
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { Grid } from '../../components/Card';
import { FilterBar } from '../../components/FilterBar';
import { PAGE_FILTERS } from '../../components/filterConfig';
import { KpiRow, KpiTile } from '../../components/KpiTile';
import { LabeledSelect } from '../../components/Segmented';
import { useCompetitions, useIndex } from '../../data/queries';
import { competitionTotals, playerLookup } from '../../engine/competition';
import { hasRallyFilter } from '../../engine/filters';
import { receivers, receptionZonesByPlayer, teamSummary } from '../../engine/team';
import type { DataIndex, TeamMeta } from '../../engine/types';
import { useFilters } from '../../state/filterStore';
import { PageShell } from '../PageShell';
import { ALL_SCOPE, findTeam, useOrientedMatches, useTeamScope } from './scope';
import { SetterContextCard, SetterRotationCard } from './SetterCards';
import { PhaseCard, ReceiversCard, ReceptionZoneCard, TrendCard } from './TeamCards';
import styles from './team.module.css';

export default function TeamPage() {
  const { t } = useTranslation();
  const { teamCode } = useParams();
  const { search } = useLocation();
  const index = useIndex();

  if (!index.data) {
    return (
      <PageShell title={t('nav.team')}>
        {index.error ? t('app.noData') : t('app.loading')}
      </PageShell>
    );
  }
  const team = findTeam(index.data, teamCode);
  if (!teamCode || !team) {
    // /t 만 입력하면 최근 경기의 홈 팀으로
    const last = index.data.matches[index.data.matches.length - 1];
    const fallback = last && findTeam(index.data, last.home.code);
    if (!teamCode && fallback)
      return <Navigate to={`/t/${encodeURIComponent(fallback.code)}${search}`} replace />;
    return <PageShell title={t('nav.team')}>{t('page.notFound')}</PageShell>;
  }
  return <TeamBody index={index.data} team={team} />;
}

function TeamBody({ index, team }: { index: DataIndex; team: TeamMeta }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const filters = useFilters();
  const scope = useTeamScope(index, team, filters);
  const loaded = useOrientedMatches(scope);
  const comps = useCompetitions(scope.competitionIds);
  const filtered = hasRallyFilter(filters);

  const summary = useMemo(
    () => (loaded.matches ? teamSummary(loaded.matches, filters) : null),
    [loaded.matches, filters],
  );
  const zones = useMemo(
    () => (loaded.matches ? receptionZonesByPlayer(loaded.matches, filters) : null),
    [loaded.matches, filters],
  );
  const avg = useMemo(
    () => (comps.data ? competitionTotals(comps.data.flatMap((c) => c.matches)) : null),
    [comps.data],
  );
  const player = useMemo(() => playerLookup(index.teams), [index.teams]);
  const scopeQuery = `?c=${encodeURIComponent(scope.scope)}`;
  const recv = summary ? receivers(summary) : [];

  return (
    <div className={styles.page}>
      <h1 className="sr-only">{team.name}</h1>
      <div className={styles.toolbar}>
        <LabeledSelect
          label={t('team.pick')}
          value={team.code}
          onChange={(code) => void navigate(`/t/${encodeURIComponent(code)}${search}`)}
          options={[...index.teams]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((x) => ({ value: x.code, label: x.name }))}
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
        <FilterBar show={PAGE_FILTERS.team} opponents={scope.opponents} />
      </div>

      {scope.metas.length === 0 ? (
        <p className={styles.empty}>{t('team.noMatches')}</p>
      ) : !summary || !zones ? (
        <p className={styles.empty}>
          {t('team.loadingMatches', { done: loaded.loaded, total: loaded.total })}
        </p>
      ) : (
        <>
          <p className={styles.meta}>
            {t('team.matches', { n: summary.matches })} · {t('comp.setsN', { n: summary.sets })}
          </p>
          <KpiRow>
            <KpiTile
              label={t('metric.attack.eff')}
              k="attack.eff"
              value={summary.box.attack.eff}
              n={summary.box.attack.n}
              detail={`(${summary.box.attack.kill}−${summary.box.attack.err}−${summary.box.attack.blocked})/${summary.box.attack.n}`}
              avg={avg?.box.attack.eff}
            />
            <KpiTile
              label={t('metric.reception.positivePct')}
              k="reception.positivePct"
              value={summary.box.reception.positivePct}
              n={summary.box.reception.n}
              detail={`${summary.box.reception.positive}/${summary.box.reception.n}`}
              avg={avg?.box.reception.positivePct}
            />
            <KpiTile
              label={t('metric.sideout')}
              k="sideout"
              value={summary.sideout.pct}
              n={summary.sideout.n}
              detail={`${summary.sideout.won}/${summary.sideout.n}`}
              avg={avg?.sideout.pct}
            />
            <KpiTile
              label={t('metric.break')}
              k="break"
              value={summary.break.pct}
              n={summary.break.n}
              detail={`${summary.break.won}/${summary.break.n}`}
              avg={avg?.break.pct}
            />
          </KpiRow>
          <Grid>
            <TrendCard summary={summary} filtered={filtered} />
            <PhaseCard summary={summary} filtered={filtered} />
            <SetterContextCard dist={summary.setter} description={team.name} filtered={filtered} />
            <SetterRotationCard dist={summary.setter} description={team.name} filtered={filtered} />
            <ReceiversCard
              rows={recv}
              player={player}
              scopeQuery={scopeQuery}
              filtered={filtered}
            />
            <ReceptionZoneCard
              zones={zones}
              teamName={team.name}
              filtered={filtered}
              receiverOptions={recv.map((r) => ({
                value: r.playerId,
                label: `#${r.shirtNumber} ${player(r.playerId)?.name ?? ''}`.trim(),
              }))}
            />
          </Grid>
        </>
      )}
    </div>
  );
}
