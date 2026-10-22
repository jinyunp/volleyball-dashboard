// G-3 세터 배분 (docs/05 §5): 상황 × 타깃 100% 누적 막대(막대 안 값 라벨), 로테이션 × 타깃 히트맵, 예측 불가 지수
// 타깃 색 순서 고정: 레프트 파랑, 라이트 주황, 센터 청록, 파이프 노랑, 세터 분홍 (docs/06 §3)
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { EChart, type EChartOption } from '../../components/charts';
import { formatStat } from '../../components/format';
import { InfoTip } from '../../components/InfoTip';
import { TARGETS } from '../../engine/analysis/setterDistribution';
import { pct } from '../../engine/round';
import type { SetterContext, SetterDistribution, Target } from '../../engine/types';
import { useEchartsTheme } from '../../theme/echartsTheme';
import styles from './team.module.css';

const CONTEXTS: SetterContext[] = ['all', 'recGood', 'recPoor', 'transition'];

interface SetterCardProps {
  dist: SetterDistribution;
  description?: string;
  filtered?: boolean;
  phaseNotApplied?: boolean;
  span?: 4 | 6 | 8 | 12;
  /** 카드 키·제목 키 (선수 화면은 card.setterChoice) */
  k?: string;
  titleKey?: string;
  actions?: ReactNode;
}

const total = (c: Record<Target, number> | undefined) =>
  c ? TARGETS.reduce((a, t) => a + c[t], 0) : 0;

export function SetterContextCard({
  dist,
  description,
  filtered,
  phaseNotApplied,
  span = 6,
  k = 'card.setterDistribution',
  titleKey = 'card.setterDistribution.title',
  actions,
}: SetterCardProps) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const rows = CONTEXTS.filter((c) => total(dist.byContext[c]) > 0);

  const option = useMemo<EChartOption>(() => {
    const ys = [...rows].reverse(); // 전체가 위
    return {
      grid: { left: 136, right: 12, top: 30, bottom: 8 },
      legend: { top: 0, data: TARGETS.map((x) => t(`target.${x}`)) },
      tooltip: {
        trigger: 'item',
        formatter: (p: { seriesIndex: number; dataIndex: number }) => {
          const ctx = ys[p.dataIndex]!;
          const c = dist.byContext[ctx]!;
          const tg = TARGETS[p.seriesIndex]!;
          const n = total(c);
          return `${t(`context.${ctx}`)} · ${t(`target.${tg}`)} ${formatStat(pct(c[tg], n), true)}% (${c[tg]}/${n})`;
        },
      },
      xAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
      yAxis: {
        type: 'category',
        data: ys.map((c) => `${t(`context.${c}`)} (${total(dist.byContext[c])})`),
        axisLabel: { width: 126, overflow: 'truncate' },
      },
      series: TARGETS.map((tg, i) => ({
        name: t(`target.${tg}`),
        type: 'bar',
        stack: 'share',
        barMaxWidth: 26,
        itemStyle: { color: theme.color[i] },
        label: {
          show: true,
          color: theme.title.textStyle.color,
          fontSize: 11,
          formatter: (p: { value: number | null }) =>
            p.value !== null && p.value >= 8 ? `${Math.round(p.value)}%` : '',
        },
        data: ys.map((ctx) => pct(dist.byContext[ctx]![tg], total(dist.byContext[ctx]))),
      })),
    };
  }, [rows, dist, theme, t]);

  return (
    <Card
      title={t(titleKey)}
      k={k}
      span={span}
      description={description}
      filtered={filtered}
      phaseNotApplied={phaseNotApplied}
      actions={actions}
    >
      {rows.length ? (
        <EChart option={option} label={t(titleKey)} height={60 + rows.length * 44} />
      ) : (
        <p className={styles.empty}>{t('leader.empty')}</p>
      )}
      {/* 차트의 텍스트 대안: 상황 × 타깃 횟수 */}
      <div className="sr-only">
        <table data-testid="setter-table">
          <caption>{t(titleKey)}</caption>
          <thead>
            <tr>
              <td />
              {TARGETS.map((tg) => (
                <th key={tg} scope="col">
                  {t(`target.${tg}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c} data-context={c}>
                <th scope="row">{t(`context.${c}`)}</th>
                {TARGETS.map((tg) => (
                  <td key={tg}>{dist.byContext[c]![tg]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function SetterRotationCard({
  dist,
  description,
  filtered,
  phaseNotApplied,
  span = 6,
  actions,
}: SetterCardProps) {
  const { t } = useTranslation();
  const theme = useEchartsTheme();
  const rots = Object.keys(dist.byRotation)
    .map(Number)
    .sort((a, b) => a - b);

  const option = useMemo<EChartOption>(() => {
    const data: [number, number, number | null, number][] = [];
    rots.forEach((r, y) => {
      const c = dist.byRotation[String(r)]!;
      const n = total(c);
      TARGETS.forEach((tg, x) => data.push([x, y, pct(c[tg], n), c[tg]]));
    });
    return {
      grid: { left: 40, right: 12, top: 8, bottom: 30 },
      tooltip: {
        trigger: 'item',
        formatter: (p: { data: [number, number, number | null, number] }) => {
          const [x, y, v, cnt] = p.data;
          const r = rots[y]!;
          return `${t('filter.rotationN', { n: r })} · ${t(`target.${TARGETS[x]}`)} ${formatStat(v, true)}% (${cnt}/${total(dist.byRotation[String(r)])})`;
        },
      },
      xAxis: {
        type: 'category',
        data: TARGETS.map((x) => t(`target.${x}`)),
        splitArea: { show: false },
      },
      yAxis: { type: 'category', data: rots.map((r) => t('filter.rotationN', { n: r })) },
      visualMap: {
        show: false,
        min: 0,
        max: 100,
        dimension: 2,
        // 단일 색 명도 단계: 격자색(0%) → 팀 파랑(100%)
        inRange: { color: [theme.valueAxis.splitLine.lineStyle.color, theme.color[0]] },
      },
      series: [
        {
          type: 'heatmap',
          data,
          label: {
            show: true,
            fontSize: 11,
            color: theme.title.textStyle.color,
            formatter: (p: { data: [number, number, number | null, number] }) =>
              p.data[3] ? `${p.data[3]}` : '',
          },
          itemStyle: { borderColor: theme.tooltip.backgroundColor, borderWidth: 2 },
        },
      ],
    };
  }, [rots, dist, theme, t]);

  return (
    <Card
      title={t('card.setterRotation.title')}
      k="card.setterRotation"
      span={span}
      description={description}
      filtered={filtered}
      phaseNotApplied={phaseNotApplied}
      actions={actions}
    >
      {rots.length ? (
        <EChart
          option={option}
          label={t('card.setterRotation.title')}
          height={60 + rots.length * 30}
        />
      ) : (
        <p className={styles.empty}>{t('leader.empty')}</p>
      )}
      <div className={styles.subhead}>
        {t('card.unpredictability.title')}
        <InfoTip k="card.unpredictability" />
      </div>
      <dl className={styles.unpred} data-testid="unpredictability">
        {CONTEXTS.filter((c) => dist.unpredictability[c] !== undefined).map((c) => (
          <div key={c}>
            <dt>{t(`context.${c}`)}</dt>
            <dd>{formatStat(dist.unpredictability[c] ?? null)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
