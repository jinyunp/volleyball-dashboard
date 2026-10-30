// 시뮬레이션 카드들 (docs/06 §6.7). 상태 계산은 engine/simulation.ts, 공용 상태는 simContext.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { Segmented } from '../../components/Segmented';
import { ROTATION_ORDER } from '../../config/rotation';
import type { SimSub } from '../../config/court';
import {
  ATTACK_FROM_ZONES,
  ATTACK_SHOTS,
  ATTACK_TYPES,
  SERVE_FROM_ZONES,
  SERVE_TYPES,
  SET_TYPES,
} from '../../config/simulation';
import {
  COURT_SLOTS,
  FRONT_SLOTS,
  setterSlot,
  substitute,
  type SimScenario,
  type SimSpot,
} from '../../engine/simulation';
import type { SimFavorite } from './favorites';
import { samePick, useSim, type SimPick } from './simContext';
import { usePlayerSpots } from './spots';
import styles from './simulation.module.css';

const SUBS: SimSub[] = ['A', 'B', 'C', 'D', 'M'];
const ZONE_OPTIONS = [4, 3, 2, 7, 8, 9, 5, 6, 1];
/** 라인업 칸 (코트 모양: 전위 4 3 2 / 후위 5 6 1) */
const SLOT_GRID = [4, 3, 2, 5, 6, 1];
/** 코드값 (화면 문구 아님) */
const PICK_OPP_TO = { kind: 'oppTo' } as const;
const PICK_SET_TO = { kind: 'setTo' } as const;
const PICK_ATTACK_TO = { kind: 'attackTo' } as const;
const PLAN_KINDS = ['start', 'move'] as const;
const STARTS = 'starts';
const MOVES = 'moves';
const RECEIVER = 'receiver';
const SETTER = 'setter';
const ATTACKER = 'attacker';
const SCENARIOS: SimScenario[] = ['serve', 'attack'];
const FAV_TIME: Intl.DateTimeFormatOptions = {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
};

/* ------------------------------------------------------------------ 공용: 위치 고르기 */

function SpotPicker({
  value,
  onChange,
  pick,
  allowNone,
  label,
}: {
  value: SimSpot | null;
  onChange: (v: SimSpot | null) => void;
  pick: Exclude<SimPick, null>;
  allowNone?: boolean;
  /** 스크린리더용 (예: "레오 이동") */
  label: string;
}) {
  const { t } = useTranslation();
  const ctx = useSim();
  const on = samePick(ctx.pick, pick);
  return (
    <span className={styles.spot}>
      <select
        aria-label={`${label} ${t('sim.zone')}`}
        value={value?.zone ?? ''}
        onChange={(e) =>
          onChange(e.target.value ? { zone: Number(e.target.value), sub: value?.sub ?? 'M' } : null)
        }
      >
        {allowNone && <option value="">{t('sim.stay')}</option>}
        {ZONE_OPTIONS.map((z) => (
          <option key={z} value={z}>
            {z}
          </option>
        ))}
      </select>
      <select
        aria-label={`${label} ${t('sim.subZone')}`}
        value={value?.sub ?? 'M'}
        disabled={!value}
        onChange={(e) => value && onChange({ zone: value.zone, sub: e.target.value as SimSub })}
      >
        {SUBS.map((x) => (
          <option key={x} value={x}>
            {x === 'M' ? t('sim.center') : x}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={styles.pin}
        aria-pressed={on}
        aria-label={t('sim.pickAria', { name: label })}
        title={t('sim.pickOnCourt')}
        onClick={() => {
          ctx.setPick(on ? null : pick);
          if ('id' in pick) ctx.setSelected(pick.id);
        }}
      >
        📍
      </button>
    </span>
  );
}

/* ------------------------------------------------------------------ 즐겨찾기 */

export function FavoritesCard({
  favorites,
  active,
  onSave,
  onLoad,
  onDelete,
}: {
  favorites: SimFavorite[];
  /** 지금 보고 있는 상황 이름 */
  active: string | null;
  onSave: (name: string) => void;
  onLoad: (i: number) => void;
  onDelete: (i: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const { canEdit } = useSim();
  const [name, setName] = useState('');
  return (
    <Card title={t('card.simFavorites.title')} k="card.simFavorites">
      {canEdit && (
        <>
          <form
            className={styles.row}
            onSubmit={(e) => {
              e.preventDefault();
              onSave(name.trim());
              setName('');
            }}
          >
            <input
              className={styles.grow}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('sim.favPlaceholder')}
              aria-label={t('sim.favName')}
            />
            <button type="submit" className={styles.primary}>
              {t('sim.favSave')}
            </button>
          </form>
          <p className={styles.hint}>{t('sim.favHint')}</p>
        </>
      )}
      {favorites.length === 0 ? (
        <p className={styles.empty}>{canEdit ? t('sim.favEmpty') : t('sim.favEmptyView')}</p>
      ) : (
        <ul className={styles.favList}>
          {favorites.map((f, i) => (
            <li key={`${f.name}-${f.savedAt}`} data-active={f.name === active || undefined}>
              <span className={styles.favName}>{f.name}</span>
              <time className={styles.muted}>
                {new Date(f.savedAt).toLocaleString(i18n.resolvedLanguage, FAV_TIME)}
              </time>
              <button type="button" className={styles.btn} onClick={() => onLoad(i)}>
                {canEdit ? t('sim.favLoad') : t('sim.favView')}
              </button>
              {canEdit && (
                <button
                  type="button"
                  className={styles.btn}
                  aria-label={t('sim.favDeleteAria', { name: f.name })}
                  onClick={() => onDelete(i)}
                >
                  {t('sim.favDelete')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ 선택 선수 */

export function PlayerCard() {
  const { t } = useTranslation();
  const ctx = useSim();
  const spots = usePlayerSpots();
  const { s, selected, court } = ctx;
  const p = ctx.player(selected);
  const onCourt = !!selected && Object.values(court).includes(selected);

  let body;
  if (!p || !selected || !onCourt) {
    body = <p className={styles.empty}>{t('sim.whoEmpty')}</p>;
  } else {
    const sp = spots(selected);
    const first = s.scenario === 'serve' ? t('sim.receive') : t('sim.dig');
    const roles = [
      s.chain.receiver === selected &&
        t('sim.roleReceive', { what: first, spot: ctx.spotText(s.opp.to) }),
      s.chain.setter === selected &&
        t('sim.roleSet', {
          type: t(`sim.setTypes.${s.chain.setType}`),
          spot: ctx.spotText(s.chain.setTo),
        }),
      s.chain.attacker === selected &&
        t('sim.roleAttack', {
          type: t(`sim.shot.${s.chain.attackShot}`),
          spot: ctx.spotText(s.chain.attackTo),
        }),
    ].filter(Boolean);
    body = (
      <>
        <div className={styles.who}>
          <span className={styles.chip} data-libero={p.position === 'L' || undefined}>
            {p.shirtNumber}
          </span>
          <div>
            <strong>{ctx.label(selected).replace(/^#\d+\s*/, '')}</strong>
            <div className={styles.muted}>
              {t(`position.${p.position}`)} ({p.position})
            </div>
          </div>
        </div>
        <dl className={styles.facts}>
          <dt>{t('sim.whoRotation')}</dt>
          <dd>
            {t('sim.slotRow', {
              n: sp.slot,
              row: FRONT_SLOTS.has(sp.slot) ? t('sim.front') : t('sim.back'),
            })}
          </dd>
          <dt>{t('sim.whoStart')}</dt>
          <dd>{ctx.spotText(sp.start)}</dd>
          <dt>{t('sim.whoMove')}</dt>
          <dd>
            {sp.move ? `${ctx.spotText(sp.start)} → ${ctx.spotText(sp.move)}` : t('sim.stay')}
          </dd>
          <dt>{t('sim.whoRole')}</dt>
          <dd>{roles.length ? roles.join(' / ') : '–'}</dd>
        </dl>
        <div className={styles.row}>
          {ctx.canEdit &&
            PLAN_KINDS.map((kind) => {
              const pick = { kind, id: selected };
              const on = samePick(ctx.pick, pick);
              return (
                <button
                  key={kind}
                  type="button"
                  className={styles.btn}
                  aria-pressed={on}
                  onClick={() => ctx.setPick(on ? null : pick)}
                >
                  {t(kind === 'start' ? 'sim.pickStart' : 'sim.pickMove')}
                </button>
              );
            })}
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              ctx.setSelected(null);
              ctx.setPick(null);
            }}
          >
            {t('sim.deselect')}
          </button>
        </div>
      </>
    );
  }
  return (
    <Card title={t('card.simPlayer.title')} k="card.simPlayer">
      <div aria-live="polite">{body}</div>
    </Card>
  );
}

/* ------------------------------------------------------------------ 초기 라인업 */

export function LineupCard() {
  const { t } = useTranslation();
  const ctx = useSim();
  const { s, players } = ctx;
  const field = players.filter((p) => p.position !== 'L');
  const liberos = players.filter((p) => p.position === 'L');
  const setSlot = (slot: number, id: string) =>
    ctx.update((st) => {
      const lineup = { ...st.lineup };
      // 다른 자리에 같은 선수가 있으면 맞바꾼다
      const other = COURT_SLOTS.find((z) => z !== slot && lineup[z] === id);
      if (other) lineup[other] = lineup[slot]!;
      lineup[slot] = id;
      return { ...st, lineup };
    });
  return (
    <Card title={t('card.simLineup.title')} k="card.simLineup">
      <p className={styles.hint}>{t('sim.lineupHint', { team: ctx.teamName })}</p>
      <div className={styles.netLabel}>{t('sim.net')}</div>
      <div className={styles.slots}>
        {SLOT_GRID.map((slot) => {
          const id = s.lineup[slot];
          const pos = ctx.positionOf(id ?? '');
          return (
            <label key={slot} className={styles.slot}>
              <span className={styles.slotHead}>
                {slot === 1 ? t('sim.slotServe', { n: slot }) : t('sim.slot', { n: slot })}
                {pos && <span className={styles.pos}>{pos}</span>}
              </span>
              <select
                value={id ?? ''}
                onChange={(e) => setSlot(slot, e.target.value)}
                data-testid={`slot-${slot}`}
              >
                {field.map((p) => (
                  <option key={p.id} value={p.id}>
                    {ctx.label(p.id)}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
      <div className={styles.row}>
        <label className={styles.field}>
          <span>{t('sim.libero')}</span>
          <select
            value={s.libero ?? ''}
            onChange={(e) => ctx.update((st) => ({ ...st, libero: e.target.value || null }))}
          >
            <option value="">{t('sim.none')}</option>
            {liberos.map((p) => (
              <option key={p.id} value={p.id}>
                {ctx.label(p.id)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={s.liberoOn}
          onChange={(e) => ctx.update((st) => ({ ...st, liberoOn: e.target.checked }))}
        />
        {t('sim.liberoAuto')}
      </label>
    </Card>
  );
}

/* ------------------------------------------------------------------ 로테이션 */

export function RotationCard() {
  const { t } = useTranslation();
  const ctx = useSim();
  const sz = setterSlot(ctx.court, ctx.positionOf);
  return (
    <Card
      title={t('card.simRotation.title')}
      k="card.simRotation"
      description={t('sim.rotationHint')}
    >
      <Segmented
        label={t('card.simRotation.title')}
        options={ROTATION_ORDER.map((r) => ({ value: r as number, label: `P${r}` }))}
        value={ctx.s.rotation}
        onChange={(r) => {
          ctx.setPick(null);
          ctx.setRotation(r);
        }}
      />
      {sz && sz !== ctx.s.rotation && <p className={styles.hint}>{t('sim.setterAt', { n: sz })}</p>}
    </Card>
  );
}

/* ------------------------------------------------------------------ 교체 */

export function SubCard() {
  const { t } = useTranslation();
  const ctx = useSim();
  const { s, players } = ctx;
  const active = [...COURT_SLOTS.map((z) => s.lineup[z]), s.libero].filter((x): x is string => !!x);
  const bench = players.filter((p) => !active.includes(p.id));
  const [out, setOut] = useState('');
  const [inn, setInn] = useState('');
  const outV = active.includes(out) ? out : (active[0] ?? '');
  const inV = bench.some((p) => p.id === inn) ? inn : (bench[0]?.id ?? '');
  return (
    <Card title={t('card.simSub.title')} k="card.simSub" description={t('sim.subHint')}>
      <label className={styles.field}>
        <span>{t('sim.subOut')}</span>
        <select value={outV} onChange={(e) => setOut(e.target.value)}>
          {active.map((id) => (
            <option key={id} value={id}>
              {`${ctx.label(id)} ${ctx.positionOf(id) ?? ''}`}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        <span>{t('sim.subIn')}</span>
        <select value={inV} onChange={(e) => setInn(e.target.value)}>
          {bench.map((p) => (
            <option key={p.id} value={p.id}>
              {`${ctx.label(p.id)} ${p.position}`}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={styles.primary}
        disabled={!outV || !inV}
        onClick={() => {
          ctx.update((st) => substitute(st, outV, inV));
          if (ctx.selected === outV) ctx.setSelected(inV);
        }}
      >
        {t('sim.subDo')}
      </button>
      <ul className={styles.log}>
        {s.subs.length === 0 ? (
          <li className={styles.empty}>{t('sim.subEmpty')}</li>
        ) : (
          s.subs.map((x, i) => (
            <li key={i}>
              {t('sim.subLog', { rot: x.rotation, out: ctx.label(x.out), in: ctx.label(x.in) })}
            </li>
          ))
        )}
      </ul>
    </Card>
  );
}

/* ------------------------------------------------------------------ 상대 플레이 */

export function OppCard() {
  const { t } = useTranslation();
  const ctx = useSim();
  const { s } = ctx;
  const setOpp = (patch: Partial<typeof s.opp>) =>
    ctx.update((st) => ({ ...st, opp: { ...st.opp, ...patch } }));
  const fromLabel = (z: number, attack: boolean) =>
    attack && [1, 5, 6].includes(z) ? t(`sim.fromZoneAttack.${z}`) : t(`sim.fromZone.${z}`);
  return (
    <Card title={t('card.simOpp.title')} k="card.simOpp">
      <Segmented<SimScenario>
        label={t('sim.scenario')}
        options={SCENARIOS.map((v) => ({
          value: v,
          label: v === SCENARIOS[0] ? t('sim.scenarioServe') : t('sim.scenarioAttack'),
        }))}
        value={s.scenario}
        onChange={(v) => ctx.update((st) => ({ ...st, scenario: v }))}
      />
      {s.scenario === 'serve' ? (
        <>
          <label className={styles.field}>
            <span>{t('sim.kind')}</span>
            <select
              value={s.opp.serveType}
              onChange={(e) => setOpp({ serveType: e.target.value as typeof s.opp.serveType })}
            >
              {SERVE_TYPES.map((x) => (
                <option key={x} value={x}>
                  {t(`sim.serveType.${x}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>{t('sim.serveFrom')}</span>
            <select
              value={s.opp.serveFrom}
              onChange={(e) => setOpp({ serveFrom: Number(e.target.value) })}
            >
              {SERVE_FROM_ZONES.map((z) => (
                <option key={z} value={z}>
                  {fromLabel(z, false)}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          <label className={styles.field}>
            <span>{t('sim.kind')}</span>
            <select
              value={s.opp.attackType}
              onChange={(e) => setOpp({ attackType: e.target.value as typeof s.opp.attackType })}
            >
              {ATTACK_TYPES.map((x) => (
                <option key={x} value={x}>
                  {t(`sim.attackType.${x}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>{t('sim.attackFrom')}</span>
            <select
              value={s.opp.attackFrom}
              onChange={(e) => setOpp({ attackFrom: Number(e.target.value) })}
            >
              {ATTACK_FROM_ZONES.map((z) => (
                <option key={z} value={z}>
                  {fromLabel(z, true)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <div className={styles.field}>
        <span>{t('sim.landing')}</span>
        <SpotPicker
          value={s.opp.to}
          onChange={(v) => v && setOpp({ to: v })}
          pick={PICK_OPP_TO}
          label={t('sim.landing')}
        />
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ 우리 선수 위치 */

export function MovesCard() {
  const { t } = useTranslation();
  const ctx = useSim();
  const spots = usePlayerSpots();
  const setSpot = (kind: 'starts' | 'moves', id: string, v: SimSpot | null) =>
    ctx.update((st) => {
      const cur = st.plan[st.rotation] ?? { starts: {}, moves: {} };
      const map = { ...cur[kind] };
      if (v) map[id] = v;
      else delete map[id];
      return { ...st, plan: { ...st.plan, [st.rotation]: { ...cur, [kind]: map } } };
    });
  return (
    <Card title={t('card.simMoves.title')} k="card.simMoves">
      <p className={styles.hint}>{t('sim.movesHint')}</p>
      <div className={styles.moveList}>
        {[4, 3, 2, 5, 6, 1].map((slot) => {
          const id = ctx.court[slot];
          const p = ctx.player(id);
          if (!id || !p) return null;
          const sp = spots(id);
          const name = ctx.label(id);
          const active =
            ctx.selected === id || (ctx.pick && 'id' in ctx.pick && ctx.pick.id === id);
          return (
            <div key={id} className={styles.mv} data-active={active || undefined}>
              <div className={styles.mvHead}>
                <button
                  type="button"
                  className={styles.linkBtn}
                  aria-label={t('sim.selectAria', { name })}
                  onClick={() => ctx.setSelected(ctx.selected === id ? null : id)}
                >
                  {name}
                </button>
                <span className={styles.pos}>{p.position}</span>
                <span className={styles.mvSlot}>
                  {t('sim.slotRow', {
                    n: slot,
                    row: FRONT_SLOTS.has(slot) ? t('sim.front') : t('sim.back'),
                  })}
                </span>
              </div>
              <div className={styles.mvLine}>
                <span>{t('sim.start')}</span>
                <SpotPicker
                  value={sp.start}
                  onChange={(v) => setSpot(STARTS, id, v)}
                  pick={{ kind: PLAN_KINDS[0], id }}
                  label={`${name} ${t('sim.start')}`}
                />
              </div>
              <div className={styles.mvLine}>
                <span>{t('sim.move')}</span>
                <SpotPicker
                  value={sp.move}
                  onChange={(v) => setSpot(MOVES, id, v)}
                  pick={{ kind: PLAN_KINDS[1], id }}
                  allowNone
                  label={`${name} ${t('sim.move')}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ 우리 플레이 */

export function ChainCard() {
  const { t } = useTranslation();
  const ctx = useSim();
  const { s } = ctx;
  const ids = Object.values(ctx.court);
  const first = s.scenario === 'serve' ? t('sim.receive') : t('sim.dig');
  const setChain = (patch: Partial<typeof s.chain>) =>
    ctx.update((st) => ({ ...st, chain: { ...st.chain, ...patch } }));
  const who = (key: 'receiver' | 'setter' | 'attacker', text: string, noLibero?: boolean) => (
    <label className={styles.field}>
      <span>{text}</span>
      <select
        value={s.chain[key] && ids.includes(s.chain[key]!) ? s.chain[key]! : ''}
        onChange={(e) => setChain({ [key]: e.target.value || null })}
      >
        <option value="">{t('sim.choose')}</option>
        {ids
          .filter((id) => !noLibero || ctx.positionOf(id) !== 'L')
          .map((id) => (
            <option key={id} value={id}>
              {`${ctx.label(id)} ${ctx.positionOf(id) ?? ''}`}
            </option>
          ))}
      </select>
    </label>
  );
  return (
    <Card
      title={t('card.simChain.title')}
      k="card.simChain"
      description={t('sim.chain', { first })}
    >
      {who(RECEIVER, first)}
      <hr className={styles.sep} />
      {who(SETTER, t('sim.set'))}
      <label className={styles.field}>
        <span>{t('sim.setType')}</span>
        <select
          value={s.chain.setType}
          onChange={(e) => setChain({ setType: e.target.value as typeof s.chain.setType })}
        >
          {SET_TYPES.map((x) => (
            <option key={x} value={x}>
              {t(`sim.setTypes.${x}`)}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.field}>
        <span>{t('sim.setTo')}</span>
        <SpotPicker
          value={s.chain.setTo}
          onChange={(v) => v && setChain({ setTo: v })}
          pick={PICK_SET_TO}
          label={t('sim.setTo')}
        />
      </div>
      <hr className={styles.sep} />
      {who(ATTACKER, t('sim.attack'), true)}
      <label className={styles.field}>
        <span>{t('sim.attackShot')}</span>
        <select
          value={s.chain.attackShot}
          onChange={(e) => setChain({ attackShot: e.target.value as typeof s.chain.attackShot })}
        >
          {ATTACK_SHOTS.map((x) => (
            <option key={x} value={x}>
              {t(`sim.shot.${x}`)}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.field}>
        <span>{t('sim.attackTo')}</span>
        <SpotPicker
          value={s.chain.attackTo}
          onChange={(v) => v && setChain({ attackTo: v })}
          pick={PICK_ATTACK_TO}
          label={t('sim.attackTo')}
        />
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ 상황 정보 (보기 전용) */

export function InfoCard() {
  const { t } = useTranslation();
  const ctx = useSim();
  const { s } = ctx;
  const serve = s.scenario === 'serve';
  const first = serve ? t('sim.receive') : t('sim.dig');
  const from = serve ? s.opp.serveFrom : s.opp.attackFrom;
  const fromText =
    !serve && [1, 5, 6].includes(from)
      ? t(`sim.fromZoneAttack.${from}`)
      : t(`sim.fromZone.${from}`);
  return (
    <Card title={t('card.simInfo.title')} k="card.simInfo">
      <dl className={styles.facts} data-testid="sim-info">
        <dt>{t('sim.scenario')}</dt>
        <dd>{serve ? t('sim.badgeServe') : t('sim.badgeAttack')}</dd>
        <dt>{t('sim.kind')}</dt>
        <dd>
          {serve ? t(`sim.serveType.${s.opp.serveType}`) : t(`sim.attackType.${s.opp.attackType}`)}
        </dd>
        <dt>{serve ? t('sim.serveFrom') : t('sim.attackFrom')}</dt>
        <dd>{fromText}</dd>
        <dt>{t('sim.landing')}</dt>
        <dd>{ctx.spotText(s.opp.to)}</dd>
      </dl>
      <hr className={styles.sep} />
      <dl className={styles.facts}>
        <dt>{first}</dt>
        <dd>{ctx.label(s.chain.receiver)}</dd>
        <dt>{t('sim.set')}</dt>
        <dd>
          {`${ctx.label(s.chain.setter)} · ${t(`sim.setTypes.${s.chain.setType}`)} → ${ctx.spotText(s.chain.setTo)}`}
        </dd>
        <dt>{t('sim.attack')}</dt>
        <dd>
          {`${ctx.label(s.chain.attacker)} · ${t(`sim.shot.${s.chain.attackShot}`)} → ${ctx.spotText(s.chain.attackTo)}`}
        </dd>
      </dl>
      {s.subs.length > 0 && (
        <>
          <hr className={styles.sep} />
          <ul className={styles.log}>
            {s.subs.map((x, i) => (
              <li key={i}>
                {t('sim.subLog', { rot: x.rotation, out: ctx.label(x.out), in: ctx.label(x.in) })}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
