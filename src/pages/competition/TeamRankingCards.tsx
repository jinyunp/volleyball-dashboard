// T-3 팀 랭킹: 지표를 고르면 팀 순위 막대 + 사이드아웃% × 브레이크% 산점도. 모두 대회 전체 시도 합산
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { EChart, ratioTip, type EChartOption } from '../../components/charts';
import { formatStat } from '../../components/format';
import { InfoTip } from '../../components/InfoTip';
import { LabeledSelect } from '../../components/Segmented';
import {
  aggregateTeams,
  competitionAverages,
  rankTeams,
  TEAM_METRICS,
  type TeamMetric,
} from '../../engine/competition';
import { useEchartsTheme } from '../../theme/echartsTheme';
import type { CompetitionView } from './useCompetitionView';
import styles from './competition.module.css';

/** 지표 → [라벨 키, 툴팁 키, % 여부] */
const METRIC_META: Record<TeamMetric, [string, string, boolean]> = {
  attackEff: ['metric.attack.eff', 'attack.eff', true],
  receptionPositivePct: ['metric.reception.positivePct', 'reception.positivePct', true],
  blockPerSet: ['metric.block.perSet', 'block.perSet', false],
  serveAcePct: ['metric.serve.acePct', 'serve.acePct', true],
  serveErrPct: ['metric.serve.errPct', 'serve.errPct', true],
  sideoutPct: ['metric.sideout', 'sideout', true],
  breakPct: ['metric.break', 'break', true],
};

export function TeamRankingCard({ view }: { view: CompetitionView }) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const [metric, setMetric] = useState<TeamMetric>('attackEff');
  const ranked = useMemo(
    () => rankTeams(aggregateTeams(view.matches, view.canonical), metric),
    [view.matches, view.canonical, metric],
  );
  const [label, help, isPct] = METRIC_META[metric];

  const option = useMemo<EChartOption>(() => {
    const rows = [...ranked].reverse(); // 가로 막대: 1위가 위
    const unit = isPct ? '%' : '';
    return {
      grid: { left: 124, right: 44, top: 8, bottom: 24 },
      tooltip: {
        trigger: 'item',
        formatter: (p: { dataIndex: number }) => {
          const r = rows[p.dataIndex]!;
          const v = r.metric;
          const den = metric === 'blockPerSet' ? t('comp.setsN', { n: v.den }) : String(v.den);
          return `${view.teamName(r.team.code)} · ${t(label)} ${formatStat(v.value, isPct)}${v.value === null ? '' : unit} (${v.num}/${den})`;
        },
      },
      xAxis: { type: 'value', axisLabel: { formatter: `{value}${unit}` } },
      yAxis: {
        type: 'category',
        data: rows.map((r) => view.teamName(r.team.code)),
        axisLabel: { width: 100, overflow: 'truncate' },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 18,
          itemStyle: { color: theme.color[2] },
          label: {
            show: true,
            position: 'right',
            color: theme.textStyle.color,
            formatter: (p: { value: number | null }) =>
              p.value === null ? '' : `${formatStat(p.value, isPct)}${unit}`,
          },
          data: rows.map((r) => r.metric.value),
        },
      ],
    };
  }, [ranked, metric, label, isPct, theme, t, view]);

  return (
    <Card
      title={t('card.teamRanking.title')}
      k="card.teamRanking"
      span={6}
      actions={
        <span className={styles.metricPick}>
          <LabeledSelect
            label={t('comp.teamMetric')}
            value={metric}
            onChange={(v) => setMetric(v as TeamMetric)}
            options={TEAM_METRICS.map((m) => ({ value: m, label: t(METRIC_META[m][0]) }))}
          />
          <InfoTip k={help} />
        </span>
      }
    >
      <EChart
        option={option}
        label={`${t('card.teamRanking.title')} · ${t(label)}`}
        height={Math.max(200, ranked.length * 30 + 20)}
      />
    </Card>
  );
}

export function SoBpScatterCard({ view }: { view: CompetitionView }) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const teams = useMemo(
    () => aggregateTeams(view.matches, view.canonical),
    [view.matches, view.canonical],
  );
  const avg = competitionAverages(teams);

  const option = useMemo<EChartOption>(() => {
    const so = t('metric.sideout');
    const bp = t('metric.break');
    const pts = teams.filter((x) => x.sideout.pct !== null && x.break.pct !== null);
    const xs = pts.map((x) => x.sideout.pct!);
    const ys = pts.map((x) => x.break.pct!);
    const pad = 5;
    return {
      grid: { left: 44, right: 16, top: 16, bottom: 40 },
      tooltip: {
        trigger: 'item',
        formatter: (p: { dataIndex: number; seriesType: string }) => {
          if (p.seriesType !== 'scatter') return '';
          const x = pts[p.dataIndex]!;
          const name = view.teamName(x.code);
          return `${ratioTip(name, so, x.sideout)}<br/>${ratioTip(name, bp, x.break)}`;
        },
      },
      xAxis: {
        type: 'value',
        name: so,
        nameLocation: 'middle',
        nameGap: 26,
        min: Math.floor((Math.min(...xs, avg.sideout.pct ?? 50) - pad) / 5) * 5,
        max: Math.ceil((Math.max(...xs, avg.sideout.pct ?? 50) + pad) / 5) * 5,
        axisLabel: { formatter: '{value}%' },
      },
      yAxis: {
        type: 'value',
        name: bp,
        nameLocation: 'middle',
        nameGap: 34,
        min: Math.floor((Math.min(...ys, avg.break.pct ?? 50) - pad) / 5) * 5,
        max: Math.ceil((Math.max(...ys, avg.break.pct ?? 50) + pad) / 5) * 5,
        axisLabel: { formatter: '{value}%' },
      },
      series: [
        {
          type: 'scatter',
          symbolSize: 10,
          itemStyle: { color: theme.color[2] },
          label: {
            show: true,
            position: 'top',
            fontSize: 11,
            color: theme.textStyle.color,
            formatter: (p: { dataIndex: number }) => view.teamShort(pts[p.dataIndex]!.code),
          },
          labelLayout: { hideOverlap: true },
          data: pts.map((x) => [x.sideout.pct, x.break.pct]),
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { type: 'dashed', color: theme.valueAxis.axisLabel.color },
            label: { show: false },
            data: [
              ...(avg.sideout.pct !== null ? [{ xAxis: avg.sideout.pct }] : []),
              ...(avg.break.pct !== null ? [{ yAxis: avg.break.pct }] : []),
            ],
          },
        },
      ],
    };
  }, [teams, avg.sideout.pct, avg.break.pct, theme, t, view]);

  return (
    <Card title={t('card.soBpScatter.title')} k="card.soBpScatter" span={6}>
      <EChart option={option} label={t('card.soBpScatter.title')} height={300} />
    </Card>
  );
}
