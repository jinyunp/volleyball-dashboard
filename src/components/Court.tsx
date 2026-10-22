// 코트 SVG (docs/06 §8). 세로: 위 = 상대 코트, 아래 = 자기 코트, 가운데 굵은 선 = 네트.
// 좌표 변환은 src/config/court.ts 에서만. 레이어: 히트맵 → 격자 → 구역 번호 → 화살표 → 범례.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  COURT_H,
  COURT_W,
  HALF_H,
  NET_Y,
  SERVE_MARGIN,
  ZONE_GRID,
  jitter,
  serveStartPoint,
  zonePoint,
  zoneRect,
  type Point,
} from '../config/court';
import {
  COURT_MARKS,
  type CourtArrow,
  type CourtHeat,
  type CourtMark,
  type CourtPos,
} from './courtMarks';
import styles from './Court.module.css';

export interface CourtProps {
  /** 그림 설명 (스크린리더) */
  label: string;
  arrows?: CourtArrow[];
  heat?: CourtHeat[];
  heatColor?: 'home' | 'away';
  /** 범례 표시 (기본: 화살표가 있으면) */
  legend?: boolean;
}

const MARK_COLOR: Record<CourtMark, string> = {
  kill: 'var(--good)',
  blocked: 'var(--serious)',
  error: 'var(--critical)',
  continue: 'var(--neutral)',
};
const MARK_LABEL: Record<CourtMark, string> = {
  kill: 'outcome.kill',
  blocked: 'outcome.blocked',
  error: 'outcome.error',
  continue: 'outcome.continue',
};
const HEAT_STEPS = 5;
const HALVES = ['far', 'near'] as const;
const R = 1.6; // 끝점 반지름 (약 4.5px)

function resolve(p: CourtPos, index: number, seed: number): Point | null {
  const base =
    'serveZone' in p
      ? serveStartPoint(p.half, p.serveZone)
      : p.zone !== null
        ? zonePoint(p.half, p.zone, p.subZone)
        : null;
  if (!base) return null;
  const j = jitter(index * 2 + seed);
  return { x: base.x + j.x, y: base.y + j.y };
}

export function MarkShape({
  mark,
  x,
  y,
  r = R,
}: {
  mark: CourtMark;
  x: number;
  y: number;
  r?: number;
}) {
  const c = MARK_COLOR[mark];
  const halo = {
    stroke: 'var(--surface)',
    strokeWidth: 2,
    vectorEffect: 'non-scaling-stroke' as const,
  };
  switch (mark) {
    case 'kill':
      return <circle cx={x} cy={y} r={r} fill={c} {...halo} />;
    case 'blocked':
      return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill={c} {...halo} />;
    case 'error':
      return (
        <g>
          <path
            d={`M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`}
            {...halo}
            strokeWidth={5}
          />
          <path
            d={`M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`}
            stroke={c}
            strokeWidth={2.5}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
          />
        </g>
      );
    default:
      return (
        <circle
          cx={x}
          cy={y}
          r={r}
          fill="var(--surface)"
          stroke={c}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      );
  }
}

export function Court({ label, arrows = [], heat = [], heatColor = 'home', legend }: CourtProps) {
  const { t } = useTranslation();
  const max = Math.max(0, ...heat.map((h) => h.value));
  const marks = COURT_MARKS.filter((m) => arrows.some((a) => a.mark === m));
  // 범례 = 결과 선택 (득점·차단당함·범실·연결을 켜고 끈다)
  const [hidden, setHidden] = useState<Set<CourtMark>>(new Set());
  const shown = arrows.filter((a) => !hidden.has(a.mark));
  const toggle = (m: CourtMark) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(m)) next.delete(m);
      else next.add(m);
      return next;
    });
  const showLegend = legend ?? arrows.length > 0;
  const zones = Object.keys(ZONE_GRID).map(Number);
  const pad = 4;

  return (
    <figure className={styles.figure}>
      <svg
        className={styles.svg}
        viewBox={`${-pad} 0 ${COURT_W + pad * 2} ${COURT_H}`}
        role="img"
        aria-label={`${label} — ${t('court.opponent')} / ${t('court.own')}`}
      >
        {/* 코트 바닥 */}
        <rect x={0} y={SERVE_MARGIN} width={COURT_W} height={HALF_H * 2} fill="var(--page)" />

        {/* 히트맵: 단일 색 명도 단계 + 값 숫자 (색만으로 전달하지 않음) */}
        {heat.map((h) => {
          const r = zoneRect(h.half, h.zone);
          if (!r || !max) return null;
          const step = Math.ceil((h.value / max) * HEAT_STEPS);
          return (
            <g key={`${h.half}-${h.zone}`}>
              <title>
                {h.title ??
                  `${t('court.zone', { zone: h.zone })} · ${t('court.count', { n: h.value })}`}
              </title>
              <rect
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill={heatColor === 'home' ? 'var(--team-home)' : 'var(--team-away)'}
                fillOpacity={h.value ? 0.08 + (step / HEAT_STEPS) * 0.55 : 0}
              />
              {h.value > 0 && (
                <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 4} className={styles.heatValue}>
                  {h.value}
                </text>
              )}
            </g>
          );
        })}

        {/* 구역 격자 */}
        {HALVES.map((half) =>
          zones.map((z) => {
            const r = zoneRect(half, z)!;
            return (
              <rect
                key={`${half}-${z}`}
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill="none"
                stroke="var(--grid)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            );
          }),
        )}
        <rect
          x={0}
          y={SERVE_MARGIN}
          width={COURT_W}
          height={HALF_H * 2}
          fill="none"
          stroke="var(--axis)"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={-pad}
          x2={COURT_W + pad}
          y1={NET_Y}
          y2={NET_Y}
          stroke="var(--ink-2)"
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
        >
          <title>{t('court.net')}</title>
        </line>

        {/* 구역 번호 (옅게) */}
        {HALVES.map((half) =>
          zones.map((z) => {
            const r = zoneRect(half, z)!;
            const top = half === 'near' ? r.y + 6 : r.y + r.h - 2;
            return (
              <text key={`n-${half}-${z}`} x={r.x + 3} y={top} className={styles.zoneNo}>
                {z}
              </text>
            );
          }),
        )}

        {/* 화살표 */}
        {shown.map((a, i) => {
          const from = resolve(a.from, a.index, 1);
          const to = resolve(a.to, a.index, 0);
          if (!from || !to) return null;
          return (
            <g key={i} className={styles.arrow}>
              {a.title && <title>{a.title}</title>}
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="transparent"
                strokeWidth={10}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={MARK_COLOR[a.mark]}
                strokeOpacity={0.7}
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
              <MarkShape mark={a.mark} x={to.x} y={to.y} />
            </g>
          );
        })}
      </svg>

      {showLegend && marks.length > 0 && (
        <figcaption className={styles.legend} role="group" aria-label={t('court.outcomes')}>
          {marks.map((m) => {
            const on = !hidden.has(m);
            const n = arrows.filter((a) => a.mark === m).length;
            return (
              <button
                key={m}
                type="button"
                className={`${styles.legendItem} ${on ? '' : styles.off}`}
                aria-pressed={on}
                onClick={() => toggle(m)}
              >
                <svg viewBox="-3 -3 6 6" width="14" height="14" aria-hidden="true">
                  <MarkShape mark={m} x={0} y={0} r={2} />
                </svg>
                {t(MARK_LABEL[m])} <span className={styles.count}>{n}</span>
              </button>
            );
          })}
        </figcaption>
      )}
    </figure>
  );
}
