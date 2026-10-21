// M-6 로테이션: P1~P6 사이드아웃%·브레이크% 막대 + 시도 수. 가장 약한 사이드아웃 로테이션 강조 (라벨 + 테두리)
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { EChart, ratioTip, type EChartOption } from '../../components/charts';
import { formatStat } from '../../components/format';
import { sideoutBreak, weakestSideoutRotation } from '../../engine/stats/sideout';
import { useEchartsTheme } from '../../theme/echartsTheme';
import type { MatchView } from './useMatchView';
import styles from './match.module.css';

export function RotationCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const { side } = view;
  const sob = useMemo(() => sideoutBreak(view.rallies)[side], [view.rallies, side]);
  const weakest = weakestSideoutRotation(sob.rotations);
  const weak = sob.rotations.find((r) => r.rotation === weakest);

  const option = useMemo<EChartOption>(() => {
    const teamColor = side === 'home' ? theme.color[0]! : theme.color[1]!;
    const so = t('metric.sideout');
    const bp = t('metric.break');
    const rot = (r: number) => t('filter.rotationN', { n: r });
    const label = {
      show: true,
      position: 'top',
      fontSize: 10,
      color: theme.textStyle.color,
      formatter: (p: { data: { n: number } }) => (p.data.n ? `n=${p.data.n}` : ''),
    };
    return {
      grid: { left: 40, right: 8, top: 34, bottom: 40 },
      legend: { top: 0 },
      tooltip: {
        trigger: 'item',
        formatter: (p: { seriesIndex: number; dataIndex: number }) => {
          const r = sob.rotations[p.dataIndex]!;
          return p.seriesIndex === 0
            ? ratioTip(rot(r.rotation), so, r.sideout)
            : ratioTip(rot(r.rotation), bp, r.break);
        },
      },
      xAxis: {
        type: 'category',
        data: sob.rotations.map((r) => r.rotation),
        axisLabel: {
          interval: 0,
          formatter: (v: string) =>
            Number(v) === weakest
              ? `{weak|${rot(Number(v))}}\n{tag|▼ ${t('match.weakTag')}}`
              : rot(Number(v)),
          rich: {
            weak: { fontWeight: 'bold', color: theme.title.textStyle.color },
            tag: { fontSize: 10, color: theme.title.textStyle.color, padding: [2, 0, 0, 0] },
          },
        },
      },
      yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
      series: [
        {
          name: so,
          type: 'bar',
          itemStyle: { color: teamColor },
          label,
          data: sob.rotations.map((r) => ({
            value: r.sideout.pct,
            n: r.sideout.n,
            itemStyle:
              r.rotation === weakest
                ? { borderColor: theme.title.textStyle.color, borderWidth: 2, borderType: 'dashed' }
                : undefined,
          })),
        },
        {
          name: bp,
          type: 'bar',
          itemStyle: { color: teamColor, opacity: 0.4 },
          label,
          data: sob.rotations.map((r) => ({ value: r.break.pct, n: r.break.n })),
        },
      ],
    };
  }, [sob, weakest, side, theme, t]);

  return (
    <Card
      title={t('card.rotation.title')}
      k="card.rotation"
      span={4}
      description={view.teamName(side)}
      filtered={view.filtered}
      phaseNotApplied={!!view.filters.phase}
    >
      <EChart option={option} label={t('card.rotation.title')} height={260} />
      {weak && (
        <p className={styles.note} data-testid="weakest-rotation">
          {t('match.weakest', {
            rot: t('filter.rotationN', { n: weak.rotation }),
            pct: formatStat(weak.sideout.pct, true),
            won: weak.sideout.won,
            n: weak.sideout.n,
          })}
        </p>
      )}
    </Card>
  );
}
