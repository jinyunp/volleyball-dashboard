// 경기 화면 /m/:matchId (docs/01 §5 M-1, M-2, M-4~M-9, docs/06 §6.3)
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Grid } from '../../components/Card';
import { FilterBar } from '../../components/FilterBar';
import { PAGE_FILTERS } from '../../components/filterConfig';
import { LabeledSelect } from '../../components/Segmented';
import { WarningBanner } from '../../components/WarningBanner';
import { DataNotFoundError, SchemaMismatchError } from '../../data/fetchJson';
import { useIndex, useMatch } from '../../data/queries';
import { availableRounds, matchPassesFilters } from '../../engine/filters';
import type { DataIndex, MatchDoc } from '../../engine/types';
import { toAppLanguage } from '../../i18n';
import { formatKstDay } from '../../i18n/format';
import { useFilters } from '../../state/filterStore';
import { PageShell } from '../PageShell';
import { PlayerBoxCard, TeamBoxCard } from './BoxScoreCards';
import { AttackMapCard, ServeMapCard } from './CourtMapCards';
import { PointSourcesCard } from './PointSourcesCard';
import { RotationCard } from './RotationCard';
import { ScoreboardCard } from './ScoreboardCard';
import { ScoreFlowCard } from './ScoreFlowCard';
import { useMatchView } from './useMatchView';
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
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const navigate = useNavigate();
  const { search } = useLocation();
  const filters = useFilters();
  const view = useMatchView(doc, filters);
  const incomplete = doc.meta.warnings.filter((w) => w.code === 'MATCH_INCOMPLETE');

  // 대회·경기 선택: 대회를 바꾸면 그 대회의 최근 경기로
  const compId = doc.meta.competitionId;
  const compName = (c: DataIndex['competitions'][number]) =>
    lang === 'en' && c.nameEn ? c.nameEn : c.name;
  const matchesOf = (id: string) =>
    index.matches
      .filter((m) => m.competitionId === id)
      .sort((a, b) => b.date.localeCompare(a.date));
  const rounds = availableRounds(matchesOf(compId));
  // 라운드 필터 = 경기 선택 목록을 좁힌다 (보고 있는 경기는 남긴다)
  const inRound = (id: string) =>
    matchesOf(id).filter(
      (m) =>
        m.id === doc.meta.id ||
        matchPassesFilters(
          { date: m.date, round: m.round, home: m.home.code, away: m.away.code },
          { rounds: filters.rounds },
        ),
    );
  const go = (id: string) => void navigate(`/m/${encodeURIComponent(id)}${search}`);

  return (
    <div className={styles.page}>
      <h1 className="sr-only">{`${doc.meta.home.name} – ${doc.meta.away.name}`}</h1>
      {incomplete.map((w, i) => (
        <WarningBanner key={i} warning={w} />
      ))}

      <div className={styles.toolbar}>
        <div className={styles.matchPick}>
          <LabeledSelect
            label={t('nav.competition')}
            value={compId}
            onChange={(id) => {
              const latest = inRound(id)[0] ?? matchesOf(id)[0];
              if (latest) go(latest.id);
            }}
            options={index.competitions.map((c) => ({ value: c.id, label: compName(c) }))}
          />
          <LabeledSelect
            label={t('nav.match')}
            value={doc.meta.id}
            onChange={go}
            options={inRound(compId).map((m) => ({
              value: m.id,
              label: `${formatKstDay(m.date, lang)} ${m.home.name} vs ${m.away.name}`,
            }))}
          />
        </div>
        <FilterBar show={PAGE_FILTERS.match} rounds={rounds} sets={doc.sets.map((s) => s.set)} />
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
  );
}
