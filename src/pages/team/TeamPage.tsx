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
import { lineupCombos, type LineupSummary } from '../../engine/lineup';
import {
  receivers,
  receptionZonesByPlayer,
  teamSummary,
  type TeamSummary,
} from '../../engine/team';
import type { DataIndex, PlayerMeta, TeamMeta } from '../../engine/types';
import { useFilters } from '../../state/filterStore';
import { PageShell } from '../PageShell';
import { LineupCard } from './LineupCard';
import { ALL_SCOPE, findTeam, teamsInScope, useOrientedMatches, useTeamScope } from './scope';
import { SetterContextCard, SetterRotationCard } from './SetterCards';
import { PhaseCard, ReceiversCard, ReceptionZoneCard, TrendCard } from './TeamCards';
import styles from './team.module.css';
import { usePlayerDisplayName } from '../../i18n/playerName';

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

interface SectionProps {
  name: string;
  summary: TeamSummary;
  zones: Map<string, Map<number, number>>;
  lineup: LineupSummary;
  /** 세트 필터가 켜졌는지 (선발 라인업은 세트 필터만 적용) */
  setFiltered: boolean;
  avg: ReturnType<typeof competitionTotals> | null;
  filtered: boolean;
  player: (id: string) => PlayerMeta | undefined;
  scopeQuery: string;
  /** 섹션 제목 (상대팀이 있을 때만) */
  heading?: string;
  testId: string;
}

/** 한 팀의 KPI + 카드 묶음 (분석 팀, 상대팀에 같이 쓴다) */
function TeamSection({
  name,
  summary,
  zones,
  lineup,
  setFiltered,
  avg,
  filtered,
  player,
  scopeQuery,
  heading,
  testId,
}: SectionProps) {
  const { t } = useTranslation();
  const playerName = usePlayerDisplayName();
  const nameOf = (id: string) => {
    const info = player(id);
    return info ? playerName(info) : '';
  };
  const recv = receivers(summary);
  const b = summary.box;
  return (
    <section className={styles.section} data-testid={testId} aria-label={heading ?? name}>
      {heading && <h2 className={styles.sectionHead}>{heading}</h2>}
      <p className={styles.meta}>
        {t('team.matches', { n: summary.matches })} · {t('comp.setsN', { n: summary.sets })}
      </p>
      {/* 맨 위: 대표 선발 라인업(왼쪽) + KPI 4개(오른쪽) */}
      <div className={styles.topRow}>
        <LineupCard summary={lineup} player={player} description={name} filtered={setFiltered} />
        <div className={styles.kpiSide}>
          <KpiRow>
            <KpiTile
              label={t('metric.attack.eff')}
              k="attack.eff"
              value={b.attack.eff}
              n={b.attack.n}
              detail={`(${b.attack.kill}−${b.attack.err}−${b.attack.blocked})/${b.attack.n}`}
              avg={avg?.box.attack.eff}
            />
            <KpiTile
              label={t('metric.reception.positivePct')}
              k="reception.positivePct"
              value={b.reception.positivePct}
              n={b.reception.n}
              detail={`${b.reception.positive}/${b.reception.n}`}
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
        </div>
      </div>
      <Grid>
        <TrendCard summary={summary} filtered={filtered} />
        <PhaseCard summary={summary} filtered={filtered} />
        <SetterContextCard dist={summary.setter} description={name} filtered={filtered} />
        <SetterRotationCard dist={summary.setter} description={name} filtered={filtered} />
        <ReceiversCard rows={recv} player={player} scopeQuery={scopeQuery} filtered={filtered} />
        <ReceptionZoneCard
          zones={zones}
          teamName={name}
          filtered={filtered}
          receiverOptions={recv.map((r) => ({
            value: r.playerId,
            label: `#${r.shirtNumber} ${nameOf(r.playerId)}`.trim(),
          }))}
        />
      </Grid>
    </section>
  );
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
  // 상대팀을 고르면: 같은 경기들을 상대팀 관점으로 (필터도 상대팀 기준)
  const opponentCode = filters.opponents?.length === 1 ? filters.opponents[0]! : null;
  const oppSummary = useMemo(
    () => (opponentCode && loaded.opponents ? teamSummary(loaded.opponents, filters) : null),
    [opponentCode, loaded.opponents, filters],
  );
  const oppZones = useMemo(
    () =>
      opponentCode && loaded.opponents ? receptionZonesByPlayer(loaded.opponents, filters) : null,
    [opponentCode, loaded.opponents, filters],
  );
  const avg = useMemo(
    () => (comps.data ? competitionTotals(comps.data.flatMap((c) => c.matches)) : null),
    [comps.data],
  );
  const player = useMemo(() => playerLookup(index.teams), [index.teams]);
  // 대표 선발 라인업: 포지션은 선수 화면과 같은 값 (index.json)
  const lineup = useMemo(
    () =>
      loaded.matches ? lineupCombos(loaded.matches, filters, (id) => player(id)?.position) : null,
    [loaded.matches, filters, player],
  );
  const oppLineup = useMemo(
    () =>
      opponentCode && loaded.opponents
        ? lineupCombos(loaded.opponents, filters, (id) => player(id)?.position)
        : null,
    [opponentCode, loaded.opponents, filters, player],
  );
  const setFiltered = !!filters.sets?.length;
  // 대회 범위를 먼저 고르고, 팀 목록은 그 범위에 나온 팀만
  const scopeTeams = teamsInScope(index, scope.scope);
  const changeScope = (v: string) => {
    const teams = teamsInScope(index, v);
    if (teams.some((x) => x.code === team.code) || !teams[0]) {
      scope.setScope(v);
      return;
    }
    const q = new URLSearchParams(search);
    q.set('c', v);
    void navigate(`/t/${encodeURIComponent(teams[0].code)}?${q.toString()}`);
  };
  const scopeQuery = `?c=${encodeURIComponent(scope.scope)}`;
  const oppName = opponentCode ? scope.teamName(opponentCode) : '';
  const teamLabel = scope.teamName(team.code);

  return (
    <div className={styles.page}>
      <h1 className="sr-only">{teamLabel}</h1>
      <div className={styles.toolbar}>
        <LabeledSelect
          label={t('team.scope')}
          value={scope.scope}
          onChange={changeScope}
          options={[
            ...index.competitions.map((c) => ({ value: c.id, label: c.name })),
            { value: ALL_SCOPE, label: t('team.allCompetitions') },
          ]}
        />
        <LabeledSelect
          label={t('team.pick')}
          value={team.code}
          onChange={(code) => void navigate(`/t/${encodeURIComponent(code)}${search}`)}
          options={scopeTeams
            .map((x) => ({ value: x.code, label: scope.teamName(x.code) }))
            .sort((a, b) => a.label.localeCompare(b.label))}
        />
        <FilterBar show={PAGE_FILTERS.team} rounds={scope.rounds} opponents={scope.opponents} />
      </div>

      {scope.metas.length === 0 ? (
        <p className={styles.empty}>{t('team.noMatches')}</p>
      ) : !summary || !zones || !lineup ? (
        <p className={styles.empty}>
          {t('team.loadingMatches', { done: loaded.loaded, total: loaded.total })}
        </p>
      ) : (
        <>
          <TeamSection
            name={teamLabel}
            summary={summary}
            zones={zones}
            lineup={lineup}
            setFiltered={setFiltered}
            avg={avg}
            filtered={filtered}
            player={player}
            scopeQuery={scopeQuery}
            heading={oppSummary ? t('team.ourSection', { name: teamLabel }) : undefined}
            testId="team-section"
          />
          {oppSummary && oppZones && oppLineup && (
            <TeamSection
              name={oppName}
              summary={oppSummary}
              zones={oppZones}
              lineup={oppLineup}
              setFiltered={setFiltered}
              avg={avg}
              filtered={filtered}
              player={player}
              scopeQuery={scopeQuery}
              heading={t('team.opponentSection', { name: oppName })}
              testId="opponent-section"
            />
          )}
        </>
      )}
    </div>
  );
}
