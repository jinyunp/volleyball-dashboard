// 선수 화면 카드: P-2 경기별 추이, P-3 포지션별 맞춤 카드, P-4 서브 낙하점 분포
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { RECEPTION_HALF } from '../../config/court';
import { EChart, type EChartOption } from '../../components/charts';
import { Court } from '../../components/Court';
import { attackArrows, playMark, serveArrows, type CourtHeat } from '../../components/courtMarks';
import { formatStat } from '../../components/format';
import { InfoTip } from '../../components/InfoTip';
import { KpiRow, KpiTile } from '../../components/KpiTile';
import { StatValue } from '../../components/StatValue';
import { receptionZoneTotals } from '../../engine/analysis/serveTargets';
import {
  attackByBlockerCount,
  attackByCombination,
  FOCUS,
  quickAttack,
  serveLandingZones,
  setterCallUsage,
  type AttackLine,
  type PlayerSummary,
} from '../../engine/team';
import type { Play, Rally, SkillBox } from '../../engine/types';
import { toAppLanguage } from '../../i18n';
import { formatKstDay } from '../../i18n/format';
import { useEchartsTheme } from '../../theme/echartsTheme';
import styles from '../team/team.module.css';

const MARK_LABEL = {
  kill: 'outcome.kill',
  blocked: 'outcome.blocked',
  error: 'outcome.error',
  continue: 'outcome.continue',
} as const;
const zone = (z: number | null, sz: string | null) => `${z ?? '?'}${sz ?? ''}`;

export function PlayerTrendCard({
  summary,
  filtered,
}: {
  summary: PlayerSummary;
  filtered: boolean;
}) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const theme = useEchartsTheme();
  const x = useMemo(
    () => summary.trend.map((p) => `${formatKstDay(p.date, lang)} ${p.opponent.shortCode}`),
    [summary.trend, lang],
  );
  const base = useMemo(
    () => ({
      grid: { left: 40, right: 12, top: 16, bottom: 40 },
      xAxis: { type: 'category', data: x, axisLabel: { rotate: x.length > 6 ? 30 : 0 } },
    }),
    [x],
  );

  // 단위가 다르므로 차트를 나눈다 (한 차트 y축 하나)
  const points = useMemo<EChartOption>(
    () => ({
      ...base,
      tooltip: {
        trigger: 'item',
        formatter: (p: { dataIndex: number }) =>
          `${x[p.dataIndex]} · ${t('metric.points')} ${summary.trend[p.dataIndex]!.points}`,
      },
      yAxis: { type: 'value', minInterval: 1, name: t('metric.points') },
      series: [
        {
          type: 'bar',
          barMaxWidth: 28,
          itemStyle: { color: theme.color[0] },
          label: { show: true, position: 'top', color: theme.textStyle.color },
          data: summary.trend.map((p) => p.points),
        },
      ],
    }),
    [summary.trend, theme, t, x, base],
  );
  const eff = useMemo<EChartOption>(
    () => ({
      ...base,
      tooltip: {
        trigger: 'item',
        formatter: (p: { dataIndex: number }) => {
          const d = summary.trend[p.dataIndex]!;
          return `${x[p.dataIndex]} · ${t('metric.attack.eff')} ${formatStat(d.attackEff, true)}% (n=${d.attackN})`;
        },
      },
      yAxis: { type: 'value', axisLabel: { formatter: '{value}%' }, name: t('metric.attack.eff') },
      series: [
        {
          type: 'line',
          symbolSize: 7,
          itemStyle: { color: theme.color[2] },
          lineStyle: { color: theme.color[2] },
          data: summary.trend.map((p) => p.attackEff),
        },
      ],
    }),
    [summary.trend, theme, t, x, base],
  );
  return (
    <Card title={t('card.playerTrend.title')} k="card.playerTrend" filtered={filtered}>
      <div className={styles.twoCharts}>
        <EChart
          option={points}
          label={`${t('card.playerTrend.title')} · ${t('metric.points')}`}
          height={220}
        />
        <EChart
          option={eff}
          label={`${t('card.playerTrend.title')} · ${t('metric.attack.eff')}`}
          height={220}
        />
      </div>
    </Card>
  );
}

/** 공격 줄 표 열: [라벨 키, 툴팁 키] */
const ATTACK_COLS = [
  ['box.n', 'attack.n'],
  ['box.kill', 'attack.kill'],
  ['box.killPct', 'attack.killPct'],
  ['box.eff', 'attack.eff'],
] as const;

/** 공격 줄 표 (콤비별, 블로커 수별) */
function AttackTable({ rows, keyLabel }: { rows: AttackLine[]; keyLabel: (k: string) => string }) {
  const { t } = useTranslation();
  if (!rows.length) return <p className={styles.empty}>{t('leader.empty')}</p>;
  return (
    <div className={styles.scrollX}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th />
            {ATTACK_COLS.map(([l, h]) => (
              <th key={l} className={styles.num}>
                <span className={styles.th}>
                  {t(l)}
                  <InfoTip k={h} />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{keyLabel(r.key)}</th>
              <td className={styles.num}>{r.n}</td>
              <td className={styles.num}>{r.kill}</td>
              <td className={styles.num}>
                <StatValue value={r.killPct} pct n={r.n} />
              </td>
              <td className={styles.num}>
                <StatValue value={r.eff} pct n={r.n} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface PosProps {
  rallies: Rally[];
  /** 페이즈 필터를 공격에만 적용한 랠리 */
  attackRallies: Rally[];
  box: SkillBox;
  filtered: boolean;
  phase: boolean;
  /** 카드 제목 줄 오른쪽 (빼기 버튼) */
  actions?: ReactNode;
}

export function AttackMapCard({ attackRallies, filtered, actions }: PosProps) {
  const { t } = useTranslation();
  const describe = (p: Play) =>
    [
      p.combination,
      `${zone(p.startZone, p.startSubZone)} → ${zone(p.endZone, p.endSubZone)}`,
      t(MARK_LABEL[playMark(p)]),
      p.blockers !== null ? t('court.blockers', { n: p.blockers }) : null,
    ]
      .filter(Boolean)
      .join(' · ');
  const arrows = attackArrows(attackRallies, 'home', { player: FOCUS, describe });
  return (
    <Card
      title={t('card.attackMap.title')}
      k="card.attackMap"
      span={4}
      filtered={filtered}
      actions={actions}
    >
      <Court label={t('card.attackMap.title')} arrows={arrows} />
    </Card>
  );
}

export function BlockersCard({ attackRallies, filtered, actions }: PosProps) {
  const { t } = useTranslation();
  const rows = attackByBlockerCount(attackRallies);
  return (
    <Card
      title={t('card.blockers.title')}
      k="card.blockers"
      span={4}
      filtered={filtered}
      actions={actions}
    >
      <AttackTable
        rows={rows}
        keyLabel={(k) => (k === '3' ? t('player.blockers3') : t('player.blockersN', { n: k }))}
      />
    </Card>
  );
}

export function CombosCard({ attackRallies, filtered, actions }: PosProps) {
  const { t } = useTranslation();
  return (
    <Card
      title={t('card.combos.title')}
      k="card.combos"
      span={4}
      filtered={filtered}
      actions={actions}
    >
      <AttackTable
        rows={attackByCombination(attackRallies)}
        keyLabel={(k) => (k === '–' ? t('player.noCombo') : k)}
      />
    </Card>
  );
}

export function QuickCard({ attackRallies, box, filtered, actions }: PosProps) {
  const { t } = useTranslation();
  const q = quickAttack(attackRallies);
  return (
    <Card
      title={t('card.quick.title')}
      k="card.quick"
      span={8}
      filtered={filtered}
      actions={actions}
    >
      <KpiRow>
        <KpiTile label={t('metric.attack.n')} k="attack.n" value={q.n} pct={false} />
        <KpiTile
          label={t('metric.attack.killPct')}
          k="attack.killPct"
          value={q.killPct}
          n={q.n}
          detail={`${q.kill}/${q.n}`}
        />
        <KpiTile label={t('metric.attack.eff')} k="attack.eff" value={q.eff} n={q.n} />
        <KpiTile
          label={t('metric.block.point')}
          k="block.point"
          value={box.block.point}
          pct={false}
        />
        <KpiTile
          label={t('metric.block.positive')}
          k="block.positive"
          value={box.block.positive}
          pct={false}
        />
      </KpiRow>
    </Card>
  );
}

export function ReceptionCourtCard({ rallies, box, filtered, phase, actions }: PosProps) {
  const { t } = useTranslation();
  const heat: CourtHeat[] = [...receptionZoneTotals(rallies, 'home', FOCUS)].map(([z, v]) => ({
    half: RECEPTION_HALF,
    zone: z,
    value: v,
  }));
  return (
    <Card
      title={t('card.receptionZones.title')}
      k="card.receptionZones"
      span={4}
      filtered={filtered}
      phaseNotApplied={phase}
      actions={actions}
    >
      <Court label={t('card.receptionZones.title')} heat={heat} />
      <KpiRow>
        <KpiTile
          label={t('metric.reception.positivePct')}
          k="reception.positivePct"
          value={box.reception.positivePct}
          n={box.reception.n}
          detail={`${box.reception.positive}/${box.reception.n}`}
        />
        <KpiTile
          label={t('metric.dig.successPct')}
          k="dig.successPct"
          value={box.dig.successPct}
          n={box.dig.n}
          detail={`${box.dig.success}/${box.dig.n}`}
        />
      </KpiRow>
    </Card>
  );
}

export function SetterCallsCard({ rallies, filtered, actions }: PosProps) {
  const { t } = useTranslation();
  const rows = setterCallUsage(rallies);
  return (
    <Card
      title={t('card.setterCalls.title')}
      k="card.setterCalls"
      span={4}
      filtered={filtered}
      actions={actions}
    >
      {rows.length ? (
        <table className={styles.table}>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.key === '–' ? t('player.noCombo') : r.key}</th>
                <td className={styles.num}>{r.n}</td>
                <td className={styles.num}>
                  <StatValue value={r.share} pct />%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.empty}>{t('leader.empty')}</p>
      )}
    </Card>
  );
}

export function ServeLandingCard({ rallies, filtered, phase, actions }: PosProps) {
  const { t } = useTranslation();
  const heat: CourtHeat[] = [...serveLandingZones(rallies)].map(([z, v]) => ({
    half: 'far',
    zone: z,
    value: v,
  }));
  const describe = (p: Play) =>
    [
      `${zone(p.startZone, null)} → ${zone(p.endZone, p.endSubZone)}`,
      t(MARK_LABEL[playMark(p)]),
      t(`effect.${p.effect}`),
    ].join(' · ');
  const arrows = serveArrows(rallies, 'home', { server: FOCUS, describe });
  return (
    <Card
      title={t('card.serveLanding.title')}
      k="card.serveLanding"
      span={6}
      filtered={filtered}
      phaseNotApplied={phase}
      actions={actions}
    >
      <Court label={t('card.serveLanding.title')} heat={heat} arrows={arrows} />
    </Card>
  );
}
