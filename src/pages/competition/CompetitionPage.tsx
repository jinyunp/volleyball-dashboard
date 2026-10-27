// 대회 화면 /c/:competitionId (docs/01 §5 T-1~T-5, docs/06 §6.1·§6.2)
// CompetitionDoc + index.json 만 쓴다 (MatchDoc 를 불러오지 않는다).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { Grid } from '../../components/Card';
import { FilterBar } from '../../components/FilterBar';
import { PAGE_FILTERS } from '../../components/filterConfig';
import { LabeledSelect } from '../../components/Segmented';
import { DataNotFoundError, SchemaMismatchError } from '../../data/fetchJson';
import { pickDefaultCompetition, useCompetition, useIndex } from '../../data/queries';
import type { CompetitionDoc, DataIndex } from '../../engine/types';
import { useFilterStore, useFilters } from '../../state/filterStore';
import { PageShell } from '../PageShell';
import { LeaderboardCard } from './LeaderboardCard';
import { MatchListCard, MatchSummaryCard } from './MatchCards';
import { StandingsCard } from './StandingsCard';
import { SoBpScatterCard, TeamRankingCard } from './TeamRankingCards';
import { useCompetitionView } from './useCompetitionView';
import { parseRound } from '../../engine/filters';
import { roundLabel } from '../../i18n/format';
import styles from './competition.module.css';

export default function CompetitionPage() {
  const { t } = useTranslation();
  const { competitionId } = useParams();
  const index = useIndex();
  const comp = useCompetition(competitionId);

  if (!competitionId) {
    const target = index.data ? pickDefaultCompetition(index.data) : null;
    if (target) return <Navigate to={`/c/${encodeURIComponent(target)}`} replace />;
    return (
      <PageShell title={t('nav.competition')}>
        {index.isPending ? t('app.loading') : t('app.noData')}
      </PageShell>
    );
  }
  const err = comp.error ?? index.error;
  if (err) {
    const msg =
      err instanceof SchemaMismatchError
        ? t('app.schemaMismatch')
        : err instanceof DataNotFoundError
          ? t('comp.notFound')
          : String(err);
    return <PageShell title={t('nav.competition')}>{msg}</PageShell>;
  }
  if (!comp.data || !index.data) {
    return <PageShell title={t('nav.competition')}>{t('app.loading')}</PageShell>;
  }
  return <CompetitionBody doc={comp.data} index={index.data} />;
}

function CompetitionBody({ doc, index }: { doc: CompetitionDoc; index: DataIndex }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const filters = useFilters();
  const view = useCompetitionView(doc, index, filters);
  const setFilters = useFilterStore((s) => s.setFilters);
  const [picked, setPicked] = useState<string | undefined>();

  // 선택 경기: 고른 경기가 필터 결과에 있으면 그것, 아니면 최근 경기
  const selected =
    view.matches.find((m) => m.matchId === picked) ?? view.matches[view.matches.length - 1];
  const compName = (c: DataIndex['competitions'][number]) =>
    i18n.resolvedLanguage === 'en' && c.nameEn ? c.nameEn : c.name;

  return (
    <div className={styles.page}>
      <h1 className="sr-only">{compName(doc.meta)}</h1>
      <div className={styles.toolbar}>
        <LabeledSelect
          label={t('nav.competition')}
          value={doc.meta.id}
          onChange={(id) => void navigate(`/c/${encodeURIComponent(id)}${search}`)}
          options={index.competitions.map((c) => ({ value: c.id, label: compName(c) }))}
        />
        {view.rounds.length > 0 && (
          <LabeledSelect
            label={t('filter.round')}
            value={filters.rounds?.length === 1 ? String(filters.rounds[0]) : ''}
            onChange={(v) => {
              const r = parseRound(v);
              setFilters({ rounds: r === undefined ? undefined : [r] });
            }}
            options={[
              { value: '', label: t('filter.all') },
              ...view.rounds.map((r) => ({ value: String(r), label: roundLabel(t, r) })),
            ]}
          />
        )}
        <FilterBar show={PAGE_FILTERS.competition} opponents={view.teams} />
      </div>

      <Grid>
        <StandingsCard view={view} />
        {/* PC: 경기 목록(왼쪽) · 경기 요약(오른쪽) 나란히, 모바일: 위아래 */}
        <MatchListCard view={view} selected={selected?.matchId} onSelect={setPicked} />
        <MatchSummaryCard view={view} match={selected} />
        <TeamRankingCard view={view} />
        <SoBpScatterCard view={view} />
        <LeaderboardCard view={view} />
      </Grid>
    </div>
  );
}
