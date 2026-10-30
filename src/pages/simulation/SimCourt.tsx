// 시뮬레이션 코트 (docs/06 §6.7): 위 = 상대, 아래 = 우리 팀. 좌표는 src/config/court.ts 에서만.
// 레이어: 바닥·격자 → (고르는 중이면) 클릭 칸 → 공 경로·공격각 → 상대 → 우리 선수(선택 선수는 맨 위)
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import {
  COURT_H,
  COURT_W,
  HALF_H,
  NET_Y,
  SERVE_MARGIN,
  SIM_OPP,
  SIM_OURS,
  ZONE_GRID,
  courtPoint,
  serveStartPoint,
  spotUV,
  zoneRect,
  type Half,
  type Point,
  type SimSub,
} from '../../config/court';
import { SIM_MOVE_SECONDS, SIM_PHASES } from '../../config/simulation';
import { chainSegments, FRONT_SLOTS, type SimSpot } from '../../engine/simulation';
import { useSim } from './simContext';
import { lerp, spotPoint, usePlayerSpots } from './spots';
import styles from './simulation.module.css';

const ZONES = Object.keys(ZONE_GRID).map(Number);
const QUADS: SimSub[] = ['A', 'B', 'C', 'D'];
const PAD = 12;
/** 공 경로 구간 색: ① 상대 ② 리시브·디그 ③ 세트 ④ 우리 공격 */
const SEG_COLOR = ['var(--team-away)', 'var(--ink-2)', 'var(--cat-4)', 'var(--team-home)'];

const at = spotPoint;

export function SimCourt({ anim, showAngle }: { anim: number | null; showAngle: boolean }) {
  const { t } = useTranslation();
  const ctx = useSim();
  const { s, court, pick, selected } = ctx;
  const spots = usePlayerSpots();
  const uid = useId().replace(/:/g, '');
  const ids = Object.values(court);
  const focus = selected && ids.includes(selected) ? selected : null;
  const mine = focus ? chainSegments(s.chain, focus) : null;

  // 공 경로 5점: 상대 시작 → 낙하 → 세트 → 타점 → 공격 방향
  const start =
    s.scenario === 'serve'
      ? serveStartPoint(SIM_OPP, s.opp.serveFrom)
      : FRONT_SLOTS.has(s.opp.attackFrom)
        ? courtPoint(SIM_OPP, (spotUV(s.opp.attackFrom, 'M') ?? [0.5])[0], 0.06)
        : at(SIM_OPP, { zone: s.opp.attackFrom, sub: 'M' });
  const land = at(SIM_OURS, s.opp.to);
  const set = at(SIM_OURS, s.chain.setTo);
  const hit = s.chain.attacker && ids.includes(s.chain.attacker) ? spots(s.chain.attacker).to : set;
  const target = at(SIM_OPP, s.chain.attackTo);
  const pts = [start, land, set, hit, target];

  // 재생: 공은 구간마다 1초, 선수는 처음 SIM_MOVE_SECONDS 동안 시작 → 이동
  const playerT = anim == null ? 1 : Math.min(1, Math.max(0, anim) / SIM_MOVE_SECONDS);
  let ball: Point | null = null;
  if (anim != null) {
    const a = Math.min(SIM_PHASES, Math.max(0, anim));
    const i = Math.min(SIM_PHASES - 1, Math.floor(a));
    const p = lerp(pts[i]!, pts[i + 1]!, a - i);
    ball = { x: p.x, y: p.y - Math.sin(Math.PI * (a - i)) * (i === 2 ? 10 : 5) };
  }

  // 공격각: 타점에서 세부구역 좌우 끝까지
  const wedge = (from: Point, half: Half, v: SimSpot) => {
    const uv = spotUV(v.zone, v.sub) ?? [0.5, 0.5];
    const l = courtPoint(half, uv[0] - 1 / 12, uv[1]);
    const r = courtPoint(half, uv[0] + 1 / 12, uv[1]);
    return `${from.x},${from.y} ${l.x},${l.y} ${r.x},${r.y}`;
  };

  const pickHalf = pick?.kind === 'attackTo' ? SIM_OPP : SIM_OURS;
  const choose = (zone: number, sub: SimSub) => {
    if (!pick) return;
    const v = { zone, sub };
    const p = pick;
    if (p.kind === 'oppTo') ctx.update((st) => ({ ...st, opp: { ...st.opp, to: v } }));
    else if (p.kind === 'setTo') ctx.update((st) => ({ ...st, chain: { ...st.chain, setTo: v } }));
    else if (p.kind === 'attackTo')
      ctx.update((st) => ({ ...st, chain: { ...st.chain, attackTo: v } }));
    else if ('id' in p) {
      const key = p.kind === 'start' ? 'starts' : 'moves';
      ctx.update((st) => {
        const cur = st.plan[st.rotation] ?? { starts: {}, moves: {} };
        return {
          ...st,
          plan: { ...st.plan, [st.rotation]: { ...cur, [key]: { ...cur[key], [p.id]: v } } },
        };
      });
    }
    ctx.setPick(null);
  };

  const order = focus ? [...ids.filter((x) => x !== focus), focus] : ids;
  const oppText = t('sim.oppLabel', {
    type:
      s.scenario === 'serve'
        ? t(`sim.serveType.${s.opp.serveType}`)
        : t(`sim.attackType.${s.opp.attackType}`),
  });

  return (
    <svg
      className={`${styles.court} ${pick ? styles.picking : ''}`}
      viewBox={`${-PAD} -2 ${COURT_W + PAD * 2} ${COURT_H + 4}`}
      role="img"
      aria-label={t('sim.courtAria')}
      data-testid="sim-court"
    >
      <defs>
        {SEG_COLOR.map((c, i) => (
          <marker
            key={i}
            id={`${uid}-a${i}`}
            viewBox="0 0 10 10"
            refX={9}
            refY={5}
            markerWidth={4}
            markerHeight={4}
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill={c} />
          </marker>
        ))}
        <marker
          id={`${uid}-focus`}
          viewBox="0 0 10 10"
          refX={8}
          refY={5}
          markerWidth={4}
          markerHeight={4}
          orient="auto-start-reverse"
        >
          <path d="M0,0 L10,5 L0,10 z" fill="var(--sim-focus)" />
        </marker>
      </defs>

      {/* 바닥 · 격자 · 3m 선 · 네트 */}
      <rect
        className={styles.out}
        x={-PAD}
        y={-2}
        width={COURT_W + PAD * 2}
        height={COURT_H + 4}
        rx={3}
      />
      <rect className={styles.floor} x={0} y={SERVE_MARGIN} width={COURT_W} height={HALF_H * 2} />
      {[SIM_OPP, SIM_OURS].map((half) =>
        ZONES.map((z) => {
          const r = zoneRect(half, z)!;
          return (
            <g key={`${half}-${z}`}>
              <rect className={styles.zone} x={r.x} y={r.y} width={r.w} height={r.h} />
              <text className={styles.zoneNo} x={r.x + r.w / 2} y={r.y + r.h / 2 + 1.6}>
                {z}
              </text>
            </g>
          );
        }),
      )}
      {[SIM_OPP, SIM_OURS].map((half) => {
        const y = courtPoint(half, 0, 1 / 3).y;
        return <line key={half} className={styles.attackLine} x1={0} x2={COURT_W} y1={y} y2={y} />;
      })}
      <line className={styles.net} x1={-6} x2={COURT_W + 6} y1={NET_Y} y2={NET_Y} />
      <text className={styles.netText} x={COURT_W + 2} y={NET_Y - 2}>
        {t('sim.net')}
      </text>

      {/* 고르는 중: 사분면(A~D) + 가운데 원(중앙). 이때 다른 그림은 클릭을 받지 않는다 (CSS .picking) */}
      {pick && (
        <g className={styles.pickLayer}>
          {ZONES.map((zone) => (
            <g key={`pick-${zone}`}>
              {QUADS.map((sub) => {
                const c = at(pickHalf, { zone, sub });
                return (
                  <g key={sub}>
                    <rect
                      className={styles.cell}
                      x={c.x - 7.5}
                      y={c.y - 7.5}
                      width={15}
                      height={15}
                      onClick={() => choose(zone, sub)}
                      data-testid={`cell-${zone}${sub}`}
                    >
                      <title>{`${zone}${sub}`}</title>
                    </rect>
                    <text className={styles.cellText} x={c.x} y={c.y + 1}>
                      {`${zone}${sub}`}
                    </text>
                  </g>
                );
              })}
              {(() => {
                const c = at(pickHalf, { zone, sub: 'M' });
                return (
                  <g>
                    <circle
                      className={`${styles.cell} ${styles.cellCenter}`}
                      cx={c.x}
                      cy={c.y}
                      r={4.2}
                      onClick={() => choose(zone, 'M')}
                      data-testid={`cell-${zone}M`}
                    >
                      <title>{`${zone} ${t('sim.center')}`}</title>
                    </circle>
                    <text className={styles.cellText} x={c.x} y={c.y + 1}>
                      {t('sim.center')}
                    </text>
                  </g>
                );
              })()}
            </g>
          ))}
        </g>
      )}

      {/* 공 경로 ①~④: 선택 선수가 맡은 구간만 강조 */}
      {pts.slice(0, -1).map((a, i) => {
        const b = pts[i + 1]!;
        const on = !mine || mine.has(i + 1);
        const strong = !!mine && on;
        const mid = lerp(a, b, 0.5);
        return (
          <g key={i} opacity={on ? 1 : 0.25} data-testid={`seg-${i + 1}`} data-on={on || undefined}>
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={SEG_COLOR[i]}
              strokeWidth={strong ? 1.6 : 0.9}
              strokeDasharray={i === 0 ? undefined : '2 1.2'}
              markerEnd={`url(#${uid}-a${i})`}
            />
            <circle
              className={styles.segBadge}
              cx={mid.x}
              cy={mid.y}
              r={strong ? 3.2 : 2.6}
              stroke={SEG_COLOR[i]}
              strokeWidth={strong ? 0.9 : 0.5}
            />
            <text className={styles.segNo} x={mid.x} y={mid.y + 1.1}>
              {i + 1}
            </text>
          </g>
        );
      })}
      {showAngle && (
        <>
          <polygon className={styles.wedgeOurs} points={wedge(hit, SIM_OPP, s.chain.attackTo)} />
          {s.scenario === 'attack' && (
            <polygon className={styles.wedgeOpp} points={wedge(start, SIM_OURS, s.opp.to)} />
          )}
        </>
      )}
      <circle className={styles.landing} cx={land.x} cy={land.y} r={3.2} />

      {/* 상대: 서버·공격수 */}
      <circle className={styles.opp} cx={start.x} cy={start.y} r={3.6} />
      <text className={styles.onCourt} x={start.x} y={start.y - 5}>
        {oppText}
      </text>

      {/* 우리 선수 */}
      {order.map((id) => {
        const p = ctx.player(id);
        if (!p) return null;
        const sp = spots(id);
        const cur = lerp(sp.from, sp.to, playerT);
        const isFocus = focus === id;
        const isL = p.position === 'L';
        return (
          <g
            key={id}
            opacity={focus && !isFocus ? 0.35 : 1}
            data-testid={`sim-player-${id}`}
            data-focus={isFocus || undefined}
          >
            {(sp.move || isFocus) && (
              <circle
                className={isFocus ? styles.startFocus : styles.start}
                cx={sp.from.x}
                cy={sp.from.y}
                r={4.2}
              />
            )}
            {sp.move && (
              <line
                className={isFocus ? styles.pathFocus : styles.path}
                x1={sp.from.x}
                y1={sp.from.y}
                x2={sp.to.x}
                y2={sp.to.y}
                markerEnd={isFocus ? `url(#${uid}-focus)` : undefined}
              />
            )}
            {isFocus && (
              <>
                <text className={styles.onCourtSm} x={sp.from.x} y={sp.from.y - 5.6}>
                  {t('sim.startLabel', { spot: ctx.spotText(sp.start) })}
                </text>
                {sp.move && (
                  <text className={styles.onCourtSm} x={sp.to.x} y={sp.to.y - 5.6}>
                    {t('sim.moveLabel', { spot: ctx.spotText(sp.move) })}
                  </text>
                )}
              </>
            )}
            <g
              className={styles.playerHit}
              onClick={() => ctx.setSelected(isFocus ? null : id)}
              role="button"
              aria-label={t('sim.selectAria', { name: ctx.label(id) })}
            >
              {isFocus && <circle className={styles.halo} cx={cur.x} cy={cur.y} r={6.6} />}
              <circle
                className={isL ? styles.dotLibero : styles.dot}
                data-focus={isFocus || undefined}
                cx={cur.x}
                cy={cur.y}
                r={4.6}
              />
              <text className={isL ? styles.noLibero : styles.no} x={cur.x} y={cur.y + 1.5}>
                {p.shirtNumber}
              </text>
              <text className={styles.onCourtSm} x={cur.x} y={cur.y + 8.4}>
                {`${ctx.label(id).replace(/^#\d+\s*/, '')} ${p.position}`}
              </text>
              <title>
                {`${ctx.label(id)} · ${t('sim.startLabel', { spot: ctx.spotText(sp.start) })}${
                  sp.move ? ` → ${t('sim.moveLabel', { spot: ctx.spotText(sp.move) })}` : ''
                }`}
              </title>
            </g>
          </g>
        );
      })}

      {ball && <circle className={styles.ball} cx={ball.x} cy={ball.y} r={2.2} />}
    </svg>
  );
}
