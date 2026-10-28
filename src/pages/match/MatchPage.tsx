// 경기 화면 /m/:matchId (docs/01 §5 M-1, M-2, M-4~M-9, docs/06 §6.3)
import { Navigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Grid } from '../../components/Card';
import { FilterBar } from '../../components/FilterBar';
import { PAGE_FILTERS } from '../../components/filterConfig';
import { WarningBanner } from '../../components/WarningBanner';
import { DataNotFoundError, SchemaMismatchError } from '../../data/fetchJson';
import { useIndex, useMatch } from '../../data/queries';
import type { DataIndex, MatchDoc } from '../../engine/types';
import { useFilters } from '../../state/filterStore';
import { PageShell } from '../PageShell';
import { PlayerBoxCard, TeamBoxCard } from './BoxScoreCards';
import { AttackMapCard, ServeMapCard } from './CourtMapCards';
import { MatchNav } from './MatchNav';
import { PointSourcesCard } from './PointSourcesCard';
import { RotationCard } from './RotationCard';
import { ScoreboardCard } from './ScoreboardCard';
import { ScoreFlowCard } from './ScoreFlowCard';
import { useMatchView } from './useMatchView';
import { SIDES } from '../../engine/normalize';
import styles from './match.module.css';

export default function MatchPage() {
  const { t } = useTranslation();
  const { matchId } = useParams();
  const index = useIndex();
  const match = useMatch(matchId);

  // /m 만 입력하면 최근 경기로
  if (!matchId) {
    const last = index.data?.matches[index.data.matches.length - 1];
    if (last) return <Navigate to={`/m/${encodeURIComponent(last.id)}`} replace />;
    if (index.isPending) return <PageShell title={t('nav.match')}>{t('app.loading')}</PageShell>;
    return <PageShell title={t('nav.match')}>{t('app.noData')}</PageShell>;
  }
  if (match.error || index.error) {
    const err = match.error ?? index.error;
    const msg =
      err instanceof SchemaMismatchError
        ? t('app.schemaMismatch')
        : err instanceof DataNotFoundError
          ? t('match.notFound')
          : String(err);
    return <PageShell title={t('nav.match')}>{msg}</PageShell>;
  }
  if (!match.data) return <PageShell title={t('nav.match')}>{t('app.loading')}</PageShell>;
  if (!index.data) return <PageShell title={t('nav.match')}>{t('app.loading')}</PageShell>;
  return <MatchBody doc={match.data} index={index.data} />;
}

function MatchBody({ doc, index }: { doc: MatchDoc; index: DataIndex }) {
  const filters = useFilters();
  const view = useMatchView(doc, filters);
  const title = SIDES.map(view.teamName).join(' – ');
  const incomplete = doc.meta.warnings.filter((w) => w.code === 'MATCH_INCOMPLETE');
  // 세로 탭에서 보고 있는 경기 (index 에 없으면 경기 파일의 meta)
  const current = index.matches.find((m) => m.id === doc.meta.id) ?? doc.meta;

  return (
    <div className={styles.layout}>
      {/* 대회·라운드·경기 선택은 왼쪽 세로 탭 */}
      <MatchNav index={index} current={current} />
      <div className={styles.page}>
        <h1 className="sr-only">{title}</h1>
        {incomplete.map((w, i) => (
          <WarningBanner key={i} warning={w} />
        ))}

        <div className={styles.toolbar}>
          <FilterBar show={PAGE_FILTERS.match} sets={doc.sets.map((s) => s.set)} />
        </div>

        {/* 두 팀 기록을 한 화면에. 각 팀 카드는 그 팀 기준으로 필터 적용 */}
        <Grid>
          <ScoreboardCard doc={doc} />
          <ScoreFlowCard view={view} />
          <PointSourcesCard view={view} />
          <TeamBoxCard view={view} />
          <RotationCard view={view} />
          <ServeMapCard view={view} />
          <AttackMapCard view={view} />
          <PlayerBoxCard view={view} />
        </Grid>
      </div>
    </div>
  );
}
