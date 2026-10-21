// 경기 화면 /m/:matchId (docs/01 §5 M-1, M-2, M-4~M-9, docs/06 §6.3)
import { Navigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Grid } from '../../components/Card';
import { FilterBar } from '../../components/FilterBar';
import { PAGE_FILTERS } from '../../components/filterConfig';
import { Segmented } from '../../components/Segmented';
import { WarningBanner } from '../../components/WarningBanner';
import { DataNotFoundError, SchemaMismatchError } from '../../data/fetchJson';
import { useIndex, useMatch } from '../../data/queries';
import { SIDES } from '../../engine/normalize';
import type { MatchDoc } from '../../engine/types';
import { useFilters } from '../../state/filterStore';
import { PageShell } from '../PageShell';
import { PlayerBoxCard, TeamBoxCard } from './BoxScoreCards';
import { AttackMapCard, ServeMapCard } from './CourtMapCards';
import { PointSourcesCard } from './PointSourcesCard';
import { RotationCard } from './RotationCard';
import { ScoreboardCard } from './ScoreboardCard';
import { ScoreFlowCard } from './ScoreFlowCard';
import { useMatchView, useSideParam } from './useMatchView';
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
  return <MatchBody doc={match.data} />;
}

function MatchBody({ doc }: { doc: MatchDoc }) {
  const { t } = useTranslation();
  const filters = useFilters();
  const [side, setSide] = useSideParam();
  const view = useMatchView(doc, filters, side);
  const teamOptions = SIDES.map((s) => ({ value: s, label: doc.meta[s].name }));
  const incomplete = doc.meta.warnings.filter((w) => w.code === 'MATCH_INCOMPLETE');

  return (
    <div className={styles.page}>
      <h1 className="sr-only">{`${doc.meta.home.name} – ${doc.meta.away.name}`}</h1>
      {incomplete.map((w, i) => (
        <WarningBanner key={i} warning={w} />
      ))}

      <div className={styles.toolbar}>
        <div className={styles.teamPick}>
          <span>{t('match.team')}</span>
          <Segmented
            label={t('match.team')}
            value={side}
            onChange={setSide}
            options={teamOptions}
          />
        </div>
        <FilterBar show={PAGE_FILTERS.match} sets={doc.sets.map((s) => s.set)} />
      </div>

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
  );
}
