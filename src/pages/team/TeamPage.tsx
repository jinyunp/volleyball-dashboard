// 팀 화면 /t/:teamCode?c=:competitionId (docs/01 §5 G-1~G-5, docs/06 §6.4). 여러 경기 누적, 분석 팀 = home 으로 돌려 계산
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Grid } from '../../components/Card';
import { FilterBar } from '../../components/FilterBar';
import { PAGE_FILTERS } from '../../components/filterConfig';
import { KpiRow, KpiTile } from '../../components/KpiTile';
import { LabeledSelect, Segmented } from '../../components/Segmented';
import { useCompetitions, useIndex } from '../../data/queries';
import { competitionTotals, playerLookup } from '../../engine/competition';
import { hasRallyFilter } from '../../engine/filters';
import {
  filterByLineup,
  lineupCombos,
  lineupKey,
  parseLineupKey,
  type LineupSummary,
} from '../../engine/lineup';
import { receivers, teamSummary, type TeamSummary } from '../../engine/team';
import type { DataIndex, PlayerMeta, TeamMeta } from '../../engine/types';
import { useFilterStore, useFilters } from '../../state/filterStore';
import { PageShell } from '../PageShell';
import { LineupCard } from './LineupCard';
import {
  ALL_SCOPE,
  findTeam,
  playerTeamCode,
  teamsInScope,
  useOrientedMatches,
  useTeamScope,
} from './scope';
import { PhaseCard, ReceiversCard, TrendCard } from './TeamCards';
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
  lineup: LineupSummary;
  /** 선발 라인업 필터로 고른 조합 (없으면 null) */
  lineupFilter: string | null;
  /** 세트 필터가 켜졌는지 (선발 라인업 카드는 세트 필터만 적용) */
  setFiltered: boolean;
  avg: ReturnType<typeof competitionTotals> | null;
  filtered: boolean;
  player: (id: string) => PlayerMeta | undefined;
  scopeQuery: string;
  testId: string;
}

/** 한 팀의 KPI + 카드 묶음 (분석 팀, 상대팀에 같이 쓴다) */
function TeamSection({
  name,
  summary,
  lineup,
  lineupFilter,
  setFiltered,
  avg,
  filtered,
  player,
  scopeQuery,
  testId,
}: SectionProps) {
  const { t } = useTranslation();
  const b = summary.box;
  return (
    <section className={styles.section} data-testid={testId} aria-label={name}>
      <p className={styles.meta}>
        {t('team.matches', { n: summary.matches })} · {t('comp.setsN', { n: summary.sets })}
      </p>
      {/* 맨 위: 대표 선발 라인업(왼쪽) + KPI 4개(오른쪽) */}
      <div className={styles.topRow}>
        <LineupCard
          key={lineupFilter ?? ''}
          summary={lineup}
          player={player}
          description={name}
          filtered={setFiltered}
          activeKey={lineupFilter}
        />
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
        <PhaseCard summary={summary} filtered={filtered} />
        <TrendCard summary={summary} filtered={filtered} />
        <ReceiversCard
          rows={receivers(summary)}
          player={player}
          scopeQuery={scopeQuery}
          filtered={filtered}
        />
      </Grid>
    </section>
  );
}

/** 보는 팀 탭의 URL 쿼리: ?side=opp = 상대팀, 없으면 우리팀 */
const SIDE_PARAM = 'side';
type TeamTab = 'us' | 'opp';
const US: TeamTab = 'us';
const OPP: TeamTab = 'opp';

function TeamBody({ index, team }: { index: DataIndex; team: TeamMeta }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [params, setParams] = useSearchParams();
  const filters = useFilters();
  const setFilters = useFilterStore((s) => s.setFilters);
  const scope = useTeamScope(index, team, filters);
  const loaded = useOrientedMatches(scope);
  const comps = useCompetitions(scope.competitionIds);
  const playerName = usePlayerDisplayName();

  // 보는 팀: 상대팀 탭은 같은 경기들을 상대팀 관점으로 (필터도 상대팀 기준)
  const tab: TeamTab = params.get(SIDE_PARAM) === 'opp' ? 'opp' : 'us';
  const opponentCode = filters.opponents?.length === 1 ? filters.opponents[0]! : null;
  const needOpponent = tab === 'opp' && !opponentCode;
  const activeCode = tab === 'opp' ? opponentCode : team.code;
  const matches = needOpponent ? undefined : tab === 'opp' ? loaded.opponents : loaded.matches;
  const setTab = (v: TeamTab) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === 'opp') next.set(SIDE_PARAM, v);
        else next.delete(SIDE_PARAM);
        return next;
      },
      { replace: true },
    );

  // 선발 라인업 필터는 그 조합의 팀을 볼 때만 적용한다 (조합 = 선수 ID, 팀 코드로 시작)
  const lineupFilter =
    filters.lineup && scope.canonical(playerTeamCode(filters.lineup)) === activeCode
      ? filters.lineup
      : null;
  const filtered = hasRallyFilter(filters) || lineupFilter !== null;

  const player = useMemo(() => playerLookup(index.teams), [index.teams]);
  const summary = useMemo(() => {
    if (!matches) return null;
    const ms = lineupFilter
      ? filterByLineup(matches, lineupFilter, (id) => player(id)?.position)
      : matches;
    return teamSummary(ms, filters);
  }, [matches, lineupFilter, filters, player]);
  // 대표 선발 라인업: 포지션은 선수 화면과 같은 값 (index.json)
  const lineup = useMemo(
    () => (matches ? lineupCombos(matches, filters, (id) => player(id)?.position) : null),
    [matches, filters, player],
  );
  const avg = useMemo(
    () => (comps.data ? competitionTotals(comps.data.flatMap((c) => c.matches)) : null),
    [comps.data],
  );

  // 선발 라인업 후보 = 지금 조건에 나온 조합. 고른 조합이 다른 필터 때문에 없어져도 목록에는 남긴다 (0세트)
  const lineupOption = (key: string, sets: number) => {
    const ids = parseLineupKey(key)!;
    const names = [ids.s, ids.op, ids.ohFront, ids.ohBack].map((id) => {
      const p = player(id);
      return p ? playerName(p) : id.slice(id.indexOf(':') + 1);
    });
    return { value: key, label: t('filter.lineupOption', { names: names.join(' · '), n: sets }) };
  };
  const lineups = (lineup?.combos ?? []).map((c) => lineupOption(lineupKey(c), c.sets));
  if (lineupFilter && !lineups.some((o) => o.value === lineupFilter))
    lineups.push(lineupOption(lineupFilter, 0));

  // 대회 범위를 먼저 고르고, 팀 목록은 그 범위에 나온 팀만
  const scopeTeams = teamsInScope(index, scope.scope);
  /** 범위나 팀을 바꾸면 선발 라인업(그 팀 선수 ID)은 푼다 */
  const go = (code: string, c?: string) => {
    const q = new URLSearchParams(search);
    if (c) q.set('c', c);
    q.delete('lineup');
    const s = q.toString();
    void navigate(`/t/${encodeURIComponent(code)}${s ? `?${s}` : ''}`);
  };
  const changeScope = (v: string) => {
    const teams = teamsInScope(index, v);
    const stay = teams.some((x) => x.code === team.code) || !teams[0];
    go(stay ? team.code : teams[0]!.code, v);
  };
  const scopeQuery = `?c=${encodeURIComponent(scope.scope)}`;
  const teamLabel = scope.teamName(team.code);
  const activeName = activeCode ? scope.teamName(activeCode) : '';

  return (
    <div className={styles.page}>
      <h1 className="sr-only">{activeName || teamLabel}</h1>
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
          onChange={(code) => go(code)}
          options={scopeTeams
            .map((x) => ({ value: x.code, label: scope.teamName(x.code) }))
            .sort((a, b) => a.label.localeCompare(b.label))}
        />
        <Segmented<TeamTab>
          label={t('team.tab.label')}
          value={tab}
          onChange={setTab}
          options={[
            { value: US, label: t('team.tab.us', { name: teamLabel }) },
            {
              value: OPP,
              label: opponentCode
                ? t('team.tab.opp', { name: scope.teamName(opponentCode) })
                : t('team.tab.oppNone'),
            },
          ]}
        />
        <FilterBar
          show={PAGE_FILTERS.team}
          rounds={scope.rounds}
          opponents={scope.opponents}
          lineups={lineups}
        />
      </div>

      {needOpponent ? (
        <div className={styles.pickOpponent}>
          <p className={styles.empty}>{t('team.pickOpponent')}</p>
          <div className={styles.pickList}>
            {scope.opponents.map((o) => (
              <button
                key={o.code}
                type="button"
                className={styles.pickBtn}
                onClick={() => setFilters({ opponents: [o.code] })}
              >
                {o.name}
              </button>
            ))}
          </div>
        </div>
      ) : scope.metas.length === 0 ? (
        <p className={styles.empty}>{t('team.noMatches')}</p>
      ) : !summary || !lineup ? (
        <p className={styles.empty}>
          {t('team.loadingMatches', { done: loaded.loaded, total: loaded.total })}
        </p>
      ) : lineupFilter && summary.sets === 0 ? (
        <p className={styles.empty}>{t('team.noLineupSets')}</p>
      ) : (
        <TeamSection
          // 팀이 바뀌면 카드 안 선택(코트에 띄운 조합 등)을 처음으로
          key={activeCode}
          name={activeName}
          summary={summary}
          lineup={lineup}
          lineupFilter={lineupFilter}
          setFiltered={!!filters.sets?.length}
          avg={avg}
          filtered={filtered}
          player={player}
          scopeQuery={scopeQuery}
          testId={tab === 'opp' ? 'opponent-section' : 'team-section'}
        />
      )}
    </div>
  );
}
