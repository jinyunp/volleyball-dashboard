// 선수 화면 /p/:playerId?c=:competitionId (docs/01 §5 P-1~P-4, docs/06 §6.5)
// 포지션은 플레이 기록으로 자동 판별 (src/config/positions.ts). 포지션별 기본 카드 + "기록 추가"로 다른 카드 (?w=)
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Grid } from '../../components/Card';
import { FilterBar } from '../../components/FilterBar';
import { PAGE_FILTERS } from '../../components/filterConfig';
import { InfoTip } from '../../components/InfoTip';
import { KpiRow, KpiTile } from '../../components/KpiTile';
import { LabeledSelect } from '../../components/Segmented';
import { useIndex } from '../../data/queries';
import { setterDistribution } from '../../engine/analysis/setterDistribution';
import { hasRallyFilter } from '../../engine/filters';
import { FOCUS, playerSummary } from '../../engine/team';
import type { DataIndex, PlayerMeta, Position, TeamMeta } from '../../engine/types';
import { usePlayerDisplayName } from '../../i18n/playerName';
import { useTeamDisplayName } from '../../i18n/teamName';
import { useFilters } from '../../state/filterStore';
import { PageShell } from '../PageShell';
import {
  ALL_SCOPE,
  latestCompetition,
  latestCompetitionOf,
  playersInScope,
  playerTeamCode,
  teamsInScope,
  useOrientedMatches,
  useTeamScope,
} from '../team/scope';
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
import { SetterWorksheetCard } from './SetterWorksheetCard';

/** 선수 대시보드에 넣을 수 있는 카드 */
const WIDGETS = [
  'attackMap',
  'blockers',
  'combos',
  'quick',
  'receptionCourt',
  'setterChoice',
  'setterCalls',
  'setterRotation',
  'setterWorksheet',
  'serveLanding',
] as const;
type Widget = (typeof WIDGETS)[number];

const WIDGET_TITLE: Record<Widget, string> = {
  attackMap: 'card.attackMap.title',
  blockers: 'card.blockers.title',
  combos: 'card.combos.title',
  quick: 'card.quick.title',
  receptionCourt: 'card.receptionZones.title',
  setterChoice: 'card.setterChoice.title',
  setterCalls: 'card.setterCalls.title',
  setterRotation: 'card.setterRotation.title',
  setterWorksheet: 'card.setterWorksheet.title',
  serveLanding: 'card.serveLanding.title',
};

/** 포지션별 기본 카드 (docs/01 P-3) */
const DEFAULT_WIDGETS: Record<Position, Widget[]> = {
  OH: ['attackMap', 'blockers', 'combos', 'receptionCourt', 'serveLanding'],
  OP: ['attackMap', 'blockers', 'combos', 'serveLanding'],
  MB: ['quick', 'attackMap', 'blockers', 'serveLanding'],
  S: ['setterWorksheet', 'setterChoice', 'setterCalls', 'setterRotation', 'serveLanding'],
  L: ['receptionCourt', 'serveLanding'],
  UNKNOWN: ['attackMap', 'blockers', 'combos', 'receptionCourt', 'serveLanding'],
};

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

/**
 * 대회 범위 → 팀 → 선수 순으로 고른다 (팀 화면과 같은 방식).
 * 팀 목록은 그 범위에 나온 팀만, 선수 목록은 그 범위에 나온 그 팀 선수만.
 */
function PlayerPicker({
  index,
  scope,
  team,
  info,
}: {
  index: DataIndex;
  /** 현재 대회 범위 (대회 ID 또는 all) */
  scope: string;
  team?: TeamMeta;
  info?: PlayerMeta;
}) {
  const { t } = useTranslation();
  const playerName = usePlayerDisplayName();
  const navigate = useNavigate();
  const { search } = useLocation();
  const display = useTeamDisplayName();
  const byName = (a: TeamMeta, b: TeamMeta) => display(a.name).localeCompare(display(b.name));
  const teams = [...teamsInScope(index, scope)].sort(byName);
  const players = team ? playersInScope(index, team, scope) : [];

  const go = (c: string, id?: string) => {
    const q = new URLSearchParams(search);
    q.set('c', c);
    void navigate(`/p${id ? `/${encodeURIComponent(id)}` : ''}?${q.toString()}`);
  };
  // 범위를 바꾸면: 지금 선수가 그 범위에 있으면 그대로, 아니면 같은 팀(없으면 첫 팀)의 첫 선수
  const changeScope = (c: string) => {
    if (team && info && playersInScope(index, team, c).some((p) => p.id === info.id))
      return go(c, info.id);
    const inScope = [...teamsInScope(index, c)].sort(byName);
    const tm = (team && inScope.find((x) => x.code === team.code)) ?? inScope[0];
    go(c, tm && playersInScope(index, tm, c)[0]?.id);
  };
  const changeTeam = (code: string) => {
    const tm = index.teams.find((x) => x.code === code);
    const first = tm && playersInScope(index, tm, scope)[0];
    if (first) go(scope, first.id);
  };

  return (
    <>
      <LabeledSelect
        label={t('team.scope')}
        value={scope}
        onChange={changeScope}
        options={[
          ...index.competitions.map((c) => ({ value: c.id, label: c.name })),
          { value: ALL_SCOPE, label: t('team.allCompetitions') },
        ]}
      />
      <LabeledSelect
        label={t('team.pick')}
        value={team?.code ?? ''}
        onChange={changeTeam}
        options={[
          ...(team ? [] : [{ value: '', label: '–' }]),
          ...teams.map((x) => ({ value: x.code, label: display(x.name) })),
        ]}
      />
      {team && (
        <LabeledSelect
          label={t('player.pick')}
          value={info?.id ?? ''}
          onChange={(id) => go(scope, id)}
          options={[
            ...(info && players.some((p) => p.id === info.id) ? [] : [{ value: '', label: '–' }]),
            ...players.map((p) => ({
              value: p.id,
              // 한국어 화면에서는 국문 이름 (src/config/playerNames.ts, 없으면 원본 이름)
              label: `#${p.shirtNumber} ${playerName(p)}`,
            })),
          ]}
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
  const [params] = useSearchParams();
  if (!team || !info) {
    // 선수를 고르기 전: ?c= 가 있으면 그 범위, 없으면 가장 최근 경기의 대회
    const c = params.get('c');
    const pickScope =
      c === ALL_SCOPE || index.competitions.some((x) => x.id === c) ? c! : latestCompetition(index);
    return (
      <div className={styles.page}>
        <h1 className="sr-only">{t('nav.player')}</h1>
        <div className={styles.toolbar}>
          <PlayerPicker index={index} scope={pickScope} team={team} />
        </div>
        <p className={styles.empty}>{missing ? t('player.notFound') : t('player.choose')}</p>
      </div>
    );
  }
  return <PlayerView index={index} team={team} info={info} />;
}

function PlayerView({ index, team, info }: { index: DataIndex; team: TeamMeta; info: PlayerMeta }) {
  const { t } = useTranslation();
  const playerName = usePlayerDisplayName();
  const [params, setParams] = useSearchParams();
  const filters = useFilters();
  // ?c= 가 없으면 이 선수의 원래 팀 코드가 나온 최근 대회 (팀이 시즌마다 코드를 바꿔도 선수 기록이 있는 범위)
  const scope = useTeamScope(
    index,
    team,
    filters,
    latestCompetitionOf(index, playerTeamCode(info.id)),
  );
  const loaded = useOrientedMatches(scope);
  const filtered = hasRallyFilter(filters);

  // 카드 구성: 판별된 포지션의 기본 구성, 바꾸면 URL ?w= 에 저장 (탭 마지막 화면 기억과 함께 유지)
  const defaults = DEFAULT_WIDGETS[info.position];
  const wParam = params.get('w');
  const widgets: Widget[] =
    wParam === null
      ? defaults
      : wParam.split(',').filter((w): w is Widget => (WIDGETS as readonly string[]).includes(w));
  const setWidgets = (next: Widget[] | null) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next === null || next.join(',') === defaults.join(',')) p.delete('w');
        else p.set('w', next.join(','));
        return p;
      },
      { replace: true },
    );
  const addable = WIDGETS.filter((w) => !widgets.includes(w));
  const removeBtn = (w: Widget) => (
    <button
      type="button"
      className={styles.removeBtn}
      aria-label={t('player.removeAria', { title: t(WIDGET_TITLE[w]) })}
      title={t('player.remove')}
      onClick={() => setWidgets(widgets.filter((x) => x !== w))}
    >
      ✕
    </button>
  );

  const summary = useMemo(() => {
    if (!loaded.matches) return null;
    const entries = loaded.matches.flatMap((m) => {
      const me = m.rosters.home.find((p) => p.id === info.id);
      return me ? [{ match: m, shirt: me.shirtNumber }] : [];
    });
    return playerSummary(entries, info.id, filters);
  }, [loaded.matches, info.id, filters]);
  const setter = useMemo(
    () => (summary ? setterDistribution(summary.rallies, { player: FOCUS }).home : null),
    [summary],
  );

  const b = summary?.box;
  const pos = summary && b && { rallies: summary.rallies, box: b, filtered };

  const renderWidget = (w: Widget) => {
    if (!pos || !setter) return null;
    const actions = removeBtn(w);
    switch (w) {
      case 'attackMap':
        return <AttackMapCard key={w} {...pos} actions={actions} />;
      case 'blockers':
        return <BlockersCard key={w} {...pos} actions={actions} />;
      case 'combos':
        return <CombosCard key={w} {...pos} actions={actions} />;
      case 'quick':
        return <QuickCard key={w} {...pos} actions={actions} />;
      case 'receptionCourt':
        return <ReceptionCourtCard key={w} {...pos} actions={actions} />;
      case 'setterChoice':
        return (
          <SetterContextCard
            key={w}
            dist={setter}
            k="card.setterChoice"
            titleKey="card.setterChoice.title"
            span={8}
            filtered={filtered}
            actions={actions}
          />
        );
      case 'setterCalls':
        return <SetterCallsCard key={w} {...pos} actions={actions} />;
      case 'setterRotation':
        return (
          <SetterRotationCard
            key={w}
            dist={setter}
            span={12}
            filtered={filtered}
            actions={actions}
          />
        );
      case 'setterWorksheet':
        return (
          <SetterWorksheetCard
            key={w}
            rallies={pos.rallies}
            filtered={filtered}
            actions={actions}
          />
        );
      case 'serveLanding':
        return <ServeLandingCard key={w} {...pos} actions={actions} />;
    }
  };

  return (
    <div className={styles.page}>
      <h1 className="sr-only">{`#${info.shirtNumber} ${playerName(info)}`}</h1>
      <div className={styles.toolbar}>
        <PlayerPicker index={index} scope={scope.scope} team={team} info={info} />
        <span className={styles.badge} data-testid="position-badge">
          {t(`position.${info.position}`)}
          {info.positionBasis === 'plays' && ` (${t('player.basis.plays')})`}
          <InfoTip k="player.position" />
        </span>
        <LabeledSelect
          label={t('player.addWidget')}
          value=""
          onChange={(w) => {
            if (w) setWidgets([...widgets, w as Widget]);
          }}
          options={[
            { value: '', label: t('player.addPlaceholder') },
            ...addable.map((w) => ({ value: w, label: t(WIDGET_TITLE[w]) })),
          ]}
        />
        {wParam !== null && (
          <button type="button" className={styles.linkBtn} onClick={() => setWidgets(null)}>
            {t('player.resetWidgets')}
          </button>
        )}
        <FilterBar show={PAGE_FILTERS.player} rounds={scope.rounds} opponents={scope.opponents} />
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
            {scope.teamName(team.code)} · {t('team.matches', { n: summary.matches })} ·{' '}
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
            {widgets.map(renderWidget)}
          </Grid>
        </>
      )}
    </div>
  );
}
