// M-2 득점 흐름: 세트 탭, 랠리별 점수 차(홈 − 원정) 계단형, 타임아웃 ▼·교체 ◆ (호버에 내용),
// 최장 연속득점 구간 음영 + 문구 (색만으로 전달하지 않음). 한 경기 전체 흐름이라 랠리 필터는 세트만 반영.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { SIDES } from '../../engine/normalize';
import { EChart, type EChartOption } from '../../components/charts';
import { Segmented } from '../../components/Segmented';
import { scoreFlow } from '../../engine/analysis/scoreFlow';
import type { Side } from '../../engine/types';
import { scoreText } from '../../i18n/format';
import { useEchartsTheme } from '../../theme/echartsTheme';
import type { MatchView } from './useMatchView';
import styles from './match.module.css';

interface Tip {
  tip: string;
}

export function ScoreFlowCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const { doc, filters, teamName } = view;
  const sets = useMemo(
    () =>
      doc.sets.map((s) => s.set).filter((n) => !filters.sets?.length || filters.sets.includes(n)),
    [doc, filters.sets],
  );
  const [picked, setPicked] = useState<number | null>(null);
  const set = picked !== null && sets.includes(picked) ? picked : (sets[0] ?? 1);

  const flow = useMemo(() => scoreFlow(view.doc.rallies, view.doc.events, set), [view.doc, set]);

  const option = useMemo<EChartOption>(() => {
    const color: Record<Side, string> = { home: theme.color[0]!, away: theme.color[1]! };
    const maxAbs = Math.max(3, ...flow.points.map((p) => Math.abs(p.diff))) + 2;
    const lastRally = flow.points[flow.points.length - 1]!.rally;
    const run = flow.longestRun;
    const timeouts = flow.events.filter((e) => e.type === 'timeout');
    const subs = flow.events.filter((e) => e.type === 'substitution');
    return {
      grid: { left: 36, right: 12, top: 16, bottom: 28 },
      tooltip: { trigger: 'item', formatter: (p: { data: Tip }) => p.data.tip },
      xAxis: { type: 'value', min: 0, max: lastRally, minInterval: 1, splitLine: { show: false } },
      yAxis: {
        type: 'value',
        min: -maxAbs,
        max: maxAbs,
        minInterval: 1,
        name: t('flow.diff'),
        nameLocation: 'middle',
        nameGap: 26,
      },
      series: [
        {
          type: 'line',
          step: 'end',
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { width: 2, color: theme.textStyle.color },
          data: flow.points.map((p) => ({
            value: [p.rally, p.diff],
            itemStyle: { color: p.winner ? color[p.winner] : theme.textStyle.color },
            tip: p.winner
              ? t('flow.rally', { score: scoreText(p.score), team: teamName(p.winner) })
              : scoreText(p.score),
          })),
          markArea: run
            ? {
                silent: true,
                itemStyle: { color: color[run.team], opacity: 0.14 },
                data: [[{ xAxis: run.fromRally - 1 }, { xAxis: run.toRally }]],
              }
            : undefined,
          z: 2,
        },
        {
          type: 'scatter',
          symbol: 'triangle',
          symbolRotate: 180,
          symbolSize: 11,
          data: timeouts.map((e) => ({
            value: [e.afterRally, maxAbs - 0.6],
            itemStyle: { color: color[e.team] },
            tip: t('flow.timeout', { team: teamName(e.team), score: scoreText(e.score) }),
          })),
          z: 3,
        },
        {
          type: 'scatter',
          symbol: 'diamond',
          symbolSize: 10,
          data: subs.map((e) => ({
            value: [e.afterRally, -maxAbs + 0.6],
            itemStyle: { color: color[e.team] },
            tip:
              e.type === 'substitution'
                ? t('flow.substitution', {
                    team: teamName(e.team),
                    in: e.playerIn,
                    out: e.playerOut,
                    score: scoreText(e.score),
                  })
                : '',
          })),
          z: 3,
        },
      ],
    };
  }, [flow, theme, t, teamName]);

  const run = flow.longestRun;
  return (
    <Card
      title={t('card.scoreFlow.title')}
      k="card.scoreFlow"
      span={8}
      actions={
        <Segmented
          label={t('filter.set')}
          value={set}
          onChange={setPicked}
          options={sets.map((n) => ({ value: n, label: t('filter.setN', { n }) }))}
        />
      }
    >
      <EChart option={option} label={t('card.scoreFlow.title')} height={240} />
      <div className={styles.legendRow}>
        {SIDES.map((s) => (
          <span key={s} className={styles.legendItem}>
            <span className={styles.teamDot} data-side={s} aria-hidden="true" />
            {teamName(s)}
          </span>
        ))}
        <span className={styles.legendItem}>{t('flow.legendTimeout')}</span>
        <span className={styles.legendItem}>{t('flow.legendSub')}</span>
      </div>
      {run && (
        <p className={styles.note}>
          <span className={styles.runSwatch} data-side={run.team} aria-hidden="true" />
          {t('flow.longestRun', {
            team: teamName(run.team),
            n: run.length,
            from: scoreText(run.fromScore),
            to: scoreText(run.toScore),
          })}
        </p>
      )}
    </Card>
  );
}
