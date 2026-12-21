// 팀 화면 카드: G-2 최근 기록 추이, G-4 로테이션별 SO%/BP%, G-5 리시브 효율
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Card } from '../../components/Card';
import { byRotationOrder } from '../../config/rotation';
import { EChart, ratioTip, type EChartOption } from '../../components/charts';
import { formatStat } from '../../components/format';
import { InfoTip } from '../../components/InfoTip';
import { StatValue } from '../../components/StatValue';
import type { PlayerMeta } from '../../engine/types';
import type { TeamSummary } from '../../engine/team';
import { toAppLanguage } from '../../i18n';
import { formatKstDay } from '../../i18n/format';
import { useEchartsTheme } from '../../theme/echartsTheme';
import styles from './team.module.css';
import { usePlayerDisplayName } from '../../i18n/playerName';

interface CommonProps {
  filtered: boolean;
}

export function TrendCard({ summary, filtered }: { summary: TeamSummary } & CommonProps) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const theme = useEchartsTheme();
  const option = useMemo<EChartOption>(() => {
    const x = summary.trend.map((p) => `${formatKstDay(p.date, lang)} ${p.opponent.shortCode}`);
    const eff = t('metric.attack.eff');
    const pos = t('metric.reception.positivePct');
    const so = t('metric.sideout');
    return {
      grid: { left: 40, right: 12, top: 34, bottom: 40 },
      legend: { top: 0 },
      tooltip: {
        trigger: 'item',
        formatter: (p: { seriesIndex: number; dataIndex: number }) => {
          const d = summary.trend[p.dataIndex]!;
          const head = `${x[p.dataIndex]}`;
          if (p.seriesIndex === 0)
            return `${head} · ${eff} ${formatStat(d.attackEff, true)}% (n=${d.attackN})`;
          if (p.seriesIndex === 1)
            return `${head} · ${pos} ${formatStat(d.receptionPositivePct, true)}% (n=${d.receptionN})`;
          return ratioTip(head, so, d.sideout);
        },
      },
      xAxis: { type: 'category', data: x, axisLabel: { rotate: x.length > 6 ? 30 : 0 } },
      yAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
      series: [
        {
          name: eff,
          type: 'line',
          data: summary.trend.map((p) => p.attackEff),
          itemStyle: { color: theme.color[0] },
        },
        {
          name: pos,
          type: 'line',
          data: summary.trend.map((p) => p.receptionPositivePct),
          itemStyle: { color: theme.color[2] },
        },
        {
          name: so,
          type: 'line',
          data: summary.trend.map((p) => p.sideout.pct),
          itemStyle: { color: theme.color[3] },
        },
      ].map((s) => ({ ...s, symbolSize: 7, lineStyle: { color: s.itemStyle.color } })),
    };
  }, [summary.trend, lang, theme, t]);

  return (
    <Card title={t('card.kpiTrend.title')} k="card.kpiTrend" span={12} filtered={filtered}>
      <EChart option={option} label={t('card.kpiTrend.title')} height={260} />
    </Card>
  );
}

/** 로테이션별 SO%/BP%: 전체 → P1 → P6 → P5 → P4 → P3 → P2 의 사이드아웃%·브레이크% */
export function PhaseCard({ summary, filtered }: { summary: TeamSummary } & CommonProps) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const rows = useMemo(
    () => [
      { key: 'all', label: t('filter.all'), sideout: summary.sideout, break: summary.break },
      ...byRotationOrder(summary.rotations, (r) => r.rotation).map((r) => ({
        key: String(r.rotation),
        label: t('filter.rotationN', { n: r.rotation }),
        sideout: r.sideout,
        break: r.break,
      })),
    ],
    [summary.sideout, summary.break, summary.rotations, t],
  );
  const option = useMemo<EChartOption>(() => {
    const metrics = [
      { key: 'sideout', name: t('metric.sideout'), color: theme.color[2] },
      { key: 'break', name: t('metric.break'), color: theme.color[3] },
    ] as const;
    return {
      grid: { left: 40, right: 12, top: 34, bottom: 28 },
      legend: { top: 0, itemGap: 24 },
      tooltip: {
        trigger: 'item',
        formatter: (p: { seriesIndex: number; dataIndex: number }) => {
          const row = rows[p.dataIndex]!;
          const m = metrics[p.seriesIndex]!;
          return ratioTip(row.label, m.name, row[m.key]);
        },
      },
      xAxis: { type: 'category', data: rows.map((r) => r.label), axisLabel: { interval: 0 } },
      yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
      series: metrics.map((m) => ({
        name: m.name,
        type: 'bar',
        barMaxWidth: 40,
        itemStyle: { color: m.color },
        label: {
          show: true,
          position: 'top',
          fontSize: 11,
          color: theme.textStyle.color,
          formatter: (p: { value: number | null }) =>
            p.value === null ? '' : formatStat(p.value, true),
        },
        data: rows.map((r) => r[m.key].pct),
      })),
    };
  }, [rows, theme, t]);

  return (
    <Card title={t('card.phase.title')} k="card.phase" span={12} filtered={filtered}>
      <EChart option={option} label={t('card.phase.title')} height={280} />
      {/* 차트의 텍스트 대안 */}
      <div className="sr-only">
        <table data-testid="phase-table">
          <caption>{t('card.phase.title')}</caption>
          <thead>
            <tr>
              <td />
              <th scope="col">{t('metric.sideout')}</th>
              <th scope="col">{t('metric.break')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} data-rotation={r.key}>
                <th scope="row">{r.label}</th>
                {[r.sideout, r.break].map((x, i) => (
                  <td key={i}>{`${formatStat(x.pct, true)} (${x.won}/${x.n})`}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function ReceiversCard({
  rows,
  player,
  scopeQuery,
  filtered,
}: {
  rows: TeamSummary['players'];
  player: (id: string) => PlayerMeta | undefined;
  scopeQuery: string;
} & CommonProps) {
  const { t } = useTranslation();
  const playerName = usePlayerDisplayName();
  const nameOf = (id: string) => {
    const info = player(id);
    return info ? playerName(info) : id;
  };
  const cols = [
    {
      label: 'box.n',
      help: 'reception.n',
      get: (b: (typeof rows)[number]['box']) => b.reception.n,
      pct: false,
    },
    {
      label: 'box.perfectPct',
      help: 'reception.perfectPct',
      get: (b: (typeof rows)[number]['box']) => b.reception.perfectPct,
      pct: true,
    },
    {
      label: 'box.positivePct',
      help: 'reception.positivePct',
      get: (b: (typeof rows)[number]['box']) => b.reception.positivePct,
      pct: true,
    },
    {
      label: 'box.eff',
      help: 'reception.eff',
      get: (b: (typeof rows)[number]['box']) => b.reception.eff,
      pct: true,
    },
  ];
  return (
    <Card title={t('card.receivers.title')} k="card.receivers" span={12} filtered={filtered}>
      <div className={styles.scrollX}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t('nav.player')}</th>
              {cols.map((c) => (
                <th key={c.label} className={styles.num}>
                  <span className={styles.th}>
                    {t(c.label)}
                    <InfoTip k={c.help} />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.playerId}>
                <td>
                  <Link
                    to={`/p/${encodeURIComponent(r.playerId)}${scopeQuery}`}
                    className={styles.link}
                  >
                    <span className={styles.shirt}>{r.shirtNumber}</span>
                    {nameOf(r.playerId)}
                  </Link>
                </td>
                {cols.map((c) => (
                  <td key={c.label} className={styles.num}>
                    <StatValue
                      value={c.get(r.box)}
                      pct={c.pct}
                      n={c.pct ? r.box.reception.n : undefined}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
