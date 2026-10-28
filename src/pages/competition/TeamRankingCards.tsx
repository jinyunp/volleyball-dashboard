// T-3 팀 랭킹: 지표를 고르면 팀 순위 막대 + 사이드아웃% × 브레이크% 산점도. 모두 대회 전체 시도 합산
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import {
  EChart,
  placeLabels,
  ratioTip,
  type EChartInstance,
  type EChartOption,
} from '../../components/charts';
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

/** 산점도 점 지름, 라벨 글자 크기 (라벨 폭은 약칭 글자 수로 어림) */
const DOT = 10;
const LABEL_FONT = 11;
const LABEL_CHAR_W = 7;
const LABEL_H = 14;
const SERIES_ID = 'teams';

export function SoBpScatterCard({ view }: { view: CompetitionView }) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const teams = useMemo(
    () => aggregateTeams(view.matches, view.canonical),
    [view.matches, view.canonical],
  );
  const avg = competitionAverages(teams);
  const pts = useMemo(
    () => teams.filter((x) => x.sideout.pct !== null && x.break.pct !== null),
    [teams],
  );

  // 라벨 자리: 그린 뒤 점의 화면 좌표로 정한다 (라벨끼리, 라벨과 점이 겹치지 않게)
  const afterRender = useCallback(
    (c: EChartInstance) => {
      if (!pts.length) return;
      const px = (v: [number, number]) => c.convertToPixel({ gridIndex: 0 }, v) as number[];
      const xAxis = (c.getOption().xAxis as { min: number; max: number }[])[0]!;
      const yAxis = (c.getOption().yAxis as { min: number; max: number }[])[0]!;
      const [l, tp] = px([xAxis.min, yAxis.max]) as [number, number];
      const [r, b] = px([xAxis.max, yAxis.min]) as [number, number];
      const items = pts.map((x) => {
        const [cx, cy] = px([x.sideout.pct!, x.break.pct!]) as [number, number];
        const text = view.teamShort(x.code);
        return { x: cx, y: cy, w: text.length * LABEL_CHAR_W + 2, h: LABEL_H };
      });
      const pos = placeLabels(items, { radius: DOT / 2, bounds: { l, t: tp, r, b } });
      // 점마다 라벨 위치: 점 상자(왼쪽 위 = 중심 − 반지름) 기준 오프셋
      c.setOption({
        series: [
          {
            id: SERIES_ID,
            data: pts.map((x, i) => {
              const q = pos[i]!;
              const it = items[i]!;
              return {
                value: [x.sideout.pct, x.break.pct],
                label: {
                  position: [q.left - (it.x - DOT / 2), q.top - (it.y - DOT / 2)],
                  align: 'left',
                  verticalAlign: 'top',
                },
              };
            }),
          },
        ],
      });
    },
    [pts, view],
  );

  const option = useMemo<EChartOption>(() => {
    const so = t('metric.sideout');
    const bp = t('metric.break');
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
          id: SERIES_ID,
          type: 'scatter',
          symbolSize: DOT,
          itemStyle: { color: theme.color[2] },
          // 라벨 자리는 afterRender 에서 정한다 (처음 한 번은 점 오른쪽)
          label: {
            show: true,
            position: 'right',
            fontSize: LABEL_FONT,
            color: theme.textStyle.color,
            formatter: (p: { dataIndex: number }) => view.teamShort(pts[p.dataIndex]!.code),
          },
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
  }, [pts, avg.sideout.pct, avg.break.pct, theme, t, view]);

  return (
    <Card title={t('card.soBpScatter.title')} k="card.soBpScatter" span={6}>
      <EChart
        option={option}
        label={t('card.soBpScatter.title')}
        height={300}
        afterRender={afterRender}
      />
    </Card>
  );
}
