// M-6 로테이션: 두 팀을 위아래로. P1~P6 사이드아웃%·브레이크% 막대 + 시도 수,
// 가장 약한 사이드아웃 로테이션 강조 (라벨 + 테두리 + 문구)
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { EChart, ratioTip, type EChartOption } from '../../components/charts';
import { formatStat } from '../../components/format';
import { byRotationOrder } from '../../config/rotation';
import { SIDES } from '../../engine/normalize';
import { sideoutBreak, weakestSideoutRotation } from '../../engine/stats/sideout';
import type { Side } from '../../engine/types';
import { useEchartsTheme } from '../../theme/echartsTheme';
import type { MatchView } from './useMatchView';
import styles from './match.module.css';

function RotationChart({ view, side }: { view: MatchView; side: Side }) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const rallies = view.rallies[side];
  const sob = useMemo(() => sideoutBreak(rallies)[side], [rallies, side]);
  // 표시 순서 P1 → P6 → P5 → P4 → P3 → P2
  const rots = useMemo(() => byRotationOrder(sob.rotations, (r) => r.rotation), [sob]);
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
      // 막대 위 = y축 값(%). 시도 수는 툴팁에
      formatter: (p: { data: { value: number | null; n: number } }) =>
        p.data.n && p.data.value !== null ? `${Math.round(p.data.value)}%` : '',
    };
    return {
      grid: { left: 40, right: 8, top: 34, bottom: 40 },
      legend: { top: 0 },
      tooltip: {
        trigger: 'item',
        formatter: (p: { seriesIndex: number; dataIndex: number }) => {
          const r = rots[p.dataIndex]!;
          return p.seriesIndex === 0
            ? ratioTip(rot(r.rotation), so, r.sideout)
            : ratioTip(rot(r.rotation), bp, r.break);
        },
      },
      xAxis: {
        type: 'category',
        data: rots.map((r) => r.rotation),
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
          data: rots.map((r) => ({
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
          data: rots.map((r) => ({ value: r.break.pct, n: r.break.n })),
        },
      ],
    };
  }, [rots, weakest, side, theme, t]);

  return (
    <div className={styles.teamBlock}>
      <h4 className={styles.teamHead}>
        <span className={styles.teamDot} data-side={side} aria-hidden="true" />
        {view.teamName(side)}
      </h4>
      <EChart
        option={option}
        label={`${t('card.rotation.title')} · ${view.teamName(side)}`}
        height={240}
      />
      {weak && (
        <p className={styles.note} data-testid={`weakest-rotation-${side}`}>
          {t('match.weakest', {
            rot: t('filter.rotationN', { n: weak.rotation }),
            pct: formatStat(weak.sideout.pct, true),
            won: weak.sideout.won,
            n: weak.sideout.n,
          })}
        </p>
      )}
    </div>
  );
}

export function RotationCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  return (
    <Card title={t('card.rotation.title')} k="card.rotation" filtered={view.filtered}>
      <div className={styles.stack}>
        {SIDES.map((s) => (
          <RotationChart key={s} view={view} side={s} />
        ))}
      </div>
    </Card>
  );
}
