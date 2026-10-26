// 컴포넌트 미리보기 (개발 모드 전용, 배포 빌드에 포함되지 않음). 라이트·다크·KO·EN 은 헤더 토글로 확인.
// 섹션 이름은 코드 이름(컴포넌트명)이라 i18n 하지 않는다 (eslint 예외: src/pages/dev/**).
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Grid } from '../../components/Card';
import { RECEPTION_HALF } from '../../config/court';
import { Court } from '../../components/Court';
import { attackArrows, serveArrows, type CourtHeat } from '../../components/courtMarks';
import { EChart, ratioTip, type EChartOption } from '../../components/charts';
import { FilterBar } from '../../components/FilterBar';
import { PAGE_FILTERS } from '../../components/filterConfig';
import { InfoTip } from '../../components/InfoTip';
import { StatValue } from '../../components/StatValue';
import { WarningBanner } from '../../components/WarningBanner';
import { useIndex, useMatch } from '../../data/queries';
import { receptionZoneTotals } from '../../engine/analysis/serveTargets';
import { filterRallies, hasRallyFilter } from '../../engine/filters';
import { sideoutBreak } from '../../engine/stats/sideout';
import type { Play, Side } from '../../engine/types';
import { useFilters } from '../../state/filterStore';
import { byRotationOrder } from '../../config/rotation';
import styles from './DevComponentsPage.module.css';

const FIXTURE_MATCH = '20261009-HYUN26-TJ';

export default function DevComponentsPage() {
  const { t } = useTranslation();
  const index = useIndex();
  const match = useMatch(FIXTURE_MATCH);
  const filters = useFilters();
  const [side, setSide] = useState<Side>('home');
  const [page, setPage] = useState<keyof typeof PAGE_FILTERS>('team');

  const doc = match.data;
  const rallies = useMemo(
    () => (doc ? filterRallies(doc.rallies, filters, side) : []),
    [doc, filters, side],
  );

  const describe = (p: Play) =>
    [
      `#${p.player}`,
      p.combination,
      `${p.startZone ?? '?'}${p.startSubZone ?? ''} → ${p.endZone ?? '?'}${p.endSubZone ?? ''}`,
      t(`effect.${p.effect}`),
      p.skill === 'A' && p.blockers !== null ? `${t('card.blockers.title')} ${p.blockers}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const serves = doc ? serveArrows(rallies, side, { describe }) : [];
  const attacks = doc ? attackArrows(rallies, side, { describe }) : [];
  const heat: CourtHeat[] = doc
    ? [...receptionZoneTotals(rallies, side)].map(([zone, value]) => ({
        half: RECEPTION_HALF,
        zone,
        value,
      }))
    : [];

  const rotationOption = useMemo<EChartOption | null>(() => {
    if (!doc) return null;
    const sob = sideoutBreak(rallies)[side];
    const rots = byRotationOrder(sob.rotations, (r) => r.rotation);
    const pctLabel = {
      show: true,
      position: 'top',
      formatter: (p: { value: number | null }) =>
        p.value === null ? '' : `${Math.round(p.value)}%`,
    };
    const so = t('metric.sideout');
    const bp = t('metric.break');
    return {
      grid: { left: 40, right: 12, top: 30, bottom: 28 },
      legend: { top: 0 },
      tooltip: {
        trigger: 'item',
        formatter: (p: { seriesIndex: number; dataIndex: number }) => {
          const r = rots[p.dataIndex]!;
          return p.seriesIndex === 0
            ? ratioTip(`P${r.rotation}`, so, r.sideout)
            : ratioTip(`P${r.rotation}`, bp, r.break);
        },
      },
      xAxis: { type: 'category', data: rots.map((r) => `P${r.rotation}`) },
      yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
      series: [
        { name: so, type: 'bar', label: pctLabel, data: rots.map((r) => r.sideout.pct) },
        { name: bp, type: 'bar', label: pctLabel, data: rots.map((r) => r.break.pct) },
      ],
    };
  }, [doc, rallies, side, t]);

  const filtered = hasRallyFilter(filters);
  const teamName = doc ? doc.meta[side].name : '';
  const opponents = index.data?.teams.map((x) => ({ code: x.code, name: x.name })) ?? [];

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>/dev/components</h1>
      <p className={styles.note}>
        Dev only. Toggle theme / language in the header. Data: {FIXTURE_MATCH}{' '}
        {match.isError && '(run npm run data:fixture)'}
      </p>

      <h2 className={styles.h2}>FilterBar</h2>
      <div className={styles.row}>
        {(Object.keys(PAGE_FILTERS) as (keyof typeof PAGE_FILTERS)[]).map((p) => (
          <button
            key={p}
            type="button"
            className={styles.tab}
            aria-pressed={page === p}
            onClick={() => setPage(p)}
          >
            {p}
          </button>
        ))}
        <span className={styles.sep} />
        {(['home', 'away'] as const).map((s) => (
          <button
            key={s}
            type="button"
            className={styles.tab}
            aria-pressed={side === s}
            onClick={() => setSide(s)}
          >
            {doc?.meta[s].name ?? s}
          </button>
        ))}
      </div>
      <FilterBar show={PAGE_FILTERS[page]} opponents={opponents} />
      <pre className={styles.pre}>
        filters = {JSON.stringify(filters)} · rallies {rallies.length}/{doc?.rallies.length ?? 0} ·
        url = {window.location.search || '(none)'}
      </pre>

      <h2 className={styles.h2}>WarningBanner</h2>
      <div className={styles.stack}>
        {doc?.meta.warnings.map((w, i) => (
          <WarningBanner key={i} warning={w} />
        ))}
        <WarningBanner code="standingsIncomplete" values={{ n: 2 }} />
        <WarningBanner code="UNKNOWN_PLAYER" values={{ team: 'SAM26', no: 0 }} />
      </div>

      <h2 className={styles.h2}>Card · InfoTip · StatValue · Grid</h2>
      <Grid>
        <Card
          title={t('card.rotation.title')}
          k="card.rotation"
          span={6}
          filtered={filtered}
          description={teamName}
          actions={<span className={styles.note}>actions</span>}
        >
          {rotationOption && <EChart option={rotationOption} label={t('card.rotation.title')} />}
        </Card>
        <Card title={t('card.teamBox.title')} k="card.teamBox" span={6} filtered={filtered}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>
                  {t('metric.serve.eff')} <InfoTip k="serve.eff" />
                </th>
                <th>
                  {t('metric.reception.perfectPct')} <InfoTip k="reception.perfectPct" />
                </th>
                <th>
                  {t('metric.sideout')} <InfoTip k="sideout" />
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="num">
                  <StatValue value={-6.9} pct n={87} />
                </td>
                <td className="num">
                  <StatValue value={75} pct n={3} />
                </td>
                <td className="num">
                  <StatValue value={null} pct n={0} />
                </td>
              </tr>
            </tbody>
          </table>
          <p className={styles.note}>n=3 → dim + title, null → –</p>
        </Card>
        <Card
          title={t('card.serveMap.title')}
          k="card.serveMap"
          span={4}
          filtered={filtered}
          description={teamName}
        >
          <Court label={t('card.serveMap.title')} arrows={serves} />
        </Card>
        <Card
          title={t('card.attackMap.title')}
          k="card.attackMap"
          span={4}
          filtered={filtered}
          description={teamName}
        >
          <Court label={t('card.attackMap.title')} arrows={attacks} />
        </Card>
        <Card
          title={t('card.receptionZones.title')}
          k="card.receptionZones"
          span={4}
          filtered={filtered}
          description={teamName}
        >
          <Court label={t('card.receptionZones.title')} heat={heat} heatColor={side} />
        </Card>
      </Grid>
    </div>
  );
}
