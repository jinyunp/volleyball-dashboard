// 팀 화면 카드: G-2 KPI 추이, G-4 페이즈 비교, G-5 리시버별 리시브·리시브 구역
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Card } from '../../components/Card';
import { RECEPTION_HALF } from '../../config/court';
import { EChart, ratioTip, type EChartOption } from '../../components/charts';
import { Court } from '../../components/Court';
import type { CourtHeat } from '../../components/courtMarks';
import { formatStat } from '../../components/format';
import { InfoTip } from '../../components/InfoTip';
import { LabeledSelect } from '../../components/Segmented';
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
    <Card title={t('card.kpiTrend.title')} k="card.kpiTrend" span={6} filtered={filtered}>
      <EChart option={option} label={t('card.kpiTrend.title')} height={260} />
    </Card>
  );
}

export function PhaseCard({ summary, filtered }: { summary: TeamSummary } & CommonProps) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const option = useMemo<EChartOption>(() => {
    const phases = ['sideout', 'breakpoint'] as const;
    const metrics = [
      { key: 'killPct', label: t('metric.attack.killPct') },
      { key: 'eff', label: t('metric.attack.eff') },
    ] as const;
    return {
      grid: { left: 40, right: 12, top: 34, bottom: 28 },
      legend: { top: 0, itemGap: 24 },
      tooltip: {
        trigger: 'item',
        formatter: (p: { seriesIndex: number; dataIndex: number }) => {
          const ph = summary.phase[phases[p.seriesIndex]!];
          const m = metrics[p.dataIndex]!;
          return `${t(`filter.phase.${phases[p.seriesIndex]}`)} · ${m.label} ${formatStat(ph[m.key], true)}% (n=${ph.n})`;
        },
      },
      xAxis: { type: 'category', data: metrics.map((m) => m.label) },
      yAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
      series: phases.map((ph, i) => ({
        name: `${t(`filter.phase.${ph}`)} (n=${summary.phase[ph].n})`,
        type: 'bar',
        barMaxWidth: 40,
        itemStyle: { color: theme.color[2 + i] },
        label: {
          show: true,
          position: 'top',
          color: theme.textStyle.color,
          formatter: (p: { value: number | null }) =>
            p.value === null ? '' : `${formatStat(p.value, true)}%`,
        },
        data: metrics.map((m) => summary.phase[ph][m.key]),
      })),
    };
  }, [summary.phase, theme, t]);

  return (
    <Card title={t('card.phase.title')} k="card.phase" span={6} filtered={filtered}>
      <EChart option={option} label={t('card.phase.title')} height={260} />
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
    <Card title={t('card.receivers.title')} k="card.receivers" span={6} filtered={filtered}>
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

export function ReceptionZoneCard({
  zones,
  receiverOptions,
  filtered,
  teamName,
}: {
  zones: Map<string, Map<number, number>>;
  receiverOptions: { value: string; label: string }[];
  teamName: string;
} & CommonProps) {
  const { t } = useTranslation();
  const [who, setWho] = useState('');
  const value = receiverOptions.some((o) => o.value === who) ? who : '';
  const totals = new Map<number, number>();
  for (const [id, z] of zones) {
    if (value && id !== value) continue;
    for (const [zone, n] of z) totals.set(zone, (totals.get(zone) ?? 0) + n);
  }
  const heat: CourtHeat[] = [...totals].map(([zone, v]) => ({
    half: RECEPTION_HALF,
    zone,
    value: v,
  }));
  return (
    <Card
      title={t('card.receptionZones.title')}
      k="card.receptionZones"
      span={6}
      description={teamName}
      filtered={filtered}
      actions={
        <LabeledSelect
          label={t('team.receiver')}
          value={value}
          onChange={setWho}
          options={[{ value: '', label: t('filter.all') }, ...receiverOptions]}
        />
      }
    >
      <Court label={`${t('card.receptionZones.title')} · ${teamName}`} heat={heat} />
    </Card>
  );
}
