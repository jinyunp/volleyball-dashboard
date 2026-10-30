// 전술 시뮬레이션 상태 계산 (docs/06 §6.7). 순수 함수: 로테이션 회전, 리베로 교대, 교체, 기본 라인업, 저장값 검증.
// 좌표는 src/config/court.ts, 종류 목록은 src/config/simulation.ts.
import { ROTATION_ORDER } from '../config/rotation';
import type { SimSub } from '../config/court';
import {
  ATTACK_FROM_ZONES,
  ATTACK_SHOTS,
  ATTACK_TYPES,
  SERVE_FROM_ZONES,
  SERVE_TYPES,
  SET_TYPES,
  type AttackShot,
  type AttackType,
  type ServeType,
  type SetType,
} from '../config/simulation';
import type { PlayerMeta, Position } from './types';

export type { SimSub };
export interface SimSpot {
  zone: number;
  sub: SimSub;
}
export type SimScenario = 'serve' | 'attack';

/** 로테이션 하나의 선수 위치: 시작(플레이 전), 이동(플레이 중). 키 = 선수 ID */
export interface SimPlan {
  starts: Record<string, SimSpot>;
  moves: Record<string, SimSpot>;
}

export interface SimState {
  /** P1 로테이션 배치: 자리(1~6) → 선수 ID */
  lineup: Record<number, string>;
  libero: string | null;
  /** 후위 MB 를 리베로로 자동 교대 */
  liberoOn: boolean;
  /** 로테이션 (세터 위치 순서 P1 → P6 → … , src/config/rotation.ts) */
  rotation: number;
  scenario: SimScenario;
  opp: {
    serveType: ServeType;
    serveFrom: number;
    attackType: AttackType;
    attackFrom: number;
    /** 상대 서브·공격 낙하 지점 (우리 코트) */
    to: SimSpot;
  };
  /** 로테이션 → 위치 계획 */
  plan: Record<number, SimPlan>;
  chain: {
    receiver: string | null;
    setter: string | null;
    setType: SetType;
    setTo: SimSpot;
    attacker: string | null;
    attackShot: AttackShot;
    /** 우리 공격 방향 (상대 코트) */
    attackTo: SimSpot;
  };
  subs: { out: string; in: string; rotation: number }[];
}

export const COURT_SLOTS = [1, 2, 3, 4, 5, 6] as const;
export const FRONT_SLOTS = new Set([2, 3, 4]);
const SUBS: SimSub[] = ['A', 'B', 'C', 'D', 'M'];

/** P1 배치를 로테이션 만큼 돌린 자리 → 선수 (시계 방향: 2→1, 1→6, 6→5, 5→4, 4→3, 3→2) */
export function rotateLineup(
  lineup: Record<number, string>,
  rotation: number,
): Record<number, string> {
  let z = { ...lineup };
  const steps = Math.max(0, (ROTATION_ORDER as readonly number[]).indexOf(rotation));
  for (let i = 0; i < steps; i++)
    z = { 1: z[2]!, 6: z[1]!, 5: z[6]!, 4: z[5]!, 3: z[4]!, 2: z[3]! };
  return z;
}

/** 코트에 선 선수 (자리 → 선수 ID). 리베로 자동 교대가 켜져 있으면 후위 MB 자리에 리베로 */
export function courtLineup(
  s: Pick<SimState, 'lineup' | 'libero' | 'liberoOn' | 'rotation'>,
  positionOf: (id: string) => Position | undefined,
): Record<number, string> {
  const z = rotateLineup(s.lineup, s.rotation);
  const out: Record<number, string> = {};
  for (const slot of COURT_SLOTS) {
    const id = z[slot];
    if (!id) continue;
    out[slot] =
      s.liberoOn && s.libero && positionOf(id) === 'MB' && !FRONT_SLOTS.has(slot) ? s.libero : id;
  }
  return out;
}

/** 세터가 선 자리 (없으면 null) */
export function setterSlot(
  court: Record<number, string>,
  positionOf: (id: string) => Position | undefined,
): number | null {
  const slot = COURT_SLOTS.find((z) => court[z] && positionOf(court[z]!) === 'S');
  return slot ?? null;
}

/** 지금 로테이션의 계획 (없으면 빈 계획) */
export function planOf(s: SimState): SimPlan {
  return s.plan[s.rotation] ?? { starts: {}, moves: {} };
}

/** 계획 하나를 바꾼 새 상태 */
export function withPlan(s: SimState, fn: (p: SimPlan) => SimPlan): SimState {
  const cur = planOf(s);
  return {
    ...s,
    plan: {
      ...s.plan,
      [s.rotation]: fn({ starts: { ...cur.starts }, moves: { ...cur.moves } }),
    },
  };
}

/**
 * 교체: 로테이션과 상관없이 바꾼다. 들어온 선수가 그 자리(또는 리베로)를 이어받고,
 * 모든 로테이션의 시작·이동 위치와 플레이 담당도 이어받는다.
 */
export function substitute(s: SimState, out: string, inn: string): SimState {
  if (!out || !inn || out === inn) return s;
  const swap = (id: string | null) => (id === out ? inn : id);
  const lineup = { ...s.lineup };
  for (const z of COURT_SLOTS) if (lineup[z] === out) lineup[z] = inn;
  const renameKeys = (m: Record<string, SimSpot>) => {
    const r = { ...m };
    if (r[out]) {
      r[inn] = r[out]!;
      delete r[out];
    }
    return r;
  };
  const plan: Record<number, SimPlan> = {};
  for (const [rot, p] of Object.entries(s.plan))
    plan[Number(rot)] = { starts: renameKeys(p.starts), moves: renameKeys(p.moves) };
  return {
    ...s,
    lineup,
    libero: swap(s.libero),
    plan,
    chain: {
      ...s.chain,
      receiver: swap(s.chain.receiver),
      setter: swap(s.chain.setter),
      attacker: swap(s.chain.attacker),
    },
    subs: [...s.subs, { out, in: inn, rotation: s.rotation }],
  };
}

/** 선택 선수가 맡은 공 경로 구간 (① 서브·공격 ② 리시브·디그 ③ 세트 ④ 공격) */
export function chainSegments(chain: SimState['chain'], id: string): Set<number> {
  const set = new Set<number>();
  if (chain.receiver === id) [1, 2].forEach((n) => set.add(n));
  if (chain.setter === id) [2, 3].forEach((n) => set.add(n));
  if (chain.attacker === id) [3, 4].forEach((n) => set.add(n));
  return set;
}

/** 출전 기록이 많은 순 (프로필의 세트·공격·리시브·디그 합) */
const activity = (p: PlayerMeta) =>
  p.profile ? p.profile.sets + p.profile.attacks + p.profile.receptions + p.profile.digs : 0;

/**
 * 기본 상태: 포지션별로 기록이 많은 선수로 P1 배치를 채운다.
 * 1 = S, 2 = OH, 3 = MB, 4 = OP, 5 = OH, 6 = MB (세터 대각선 OP, OH·MB 는 서로 대각선)
 */
export function defaultSimState(players: PlayerMeta[]): SimState {
  const byPos = (pos: Position) =>
    players.filter((p) => p.position === pos).sort((a, b) => activity(b) - activity(a));
  const used = new Set<string>();
  const take = (pos: Position) => {
    const p =
      byPos(pos).find((x) => !used.has(x.id)) ??
      players.filter((x) => x.position !== 'L').find((x) => !used.has(x.id));
    if (p) used.add(p.id);
    return p?.id;
  };
  const want: [number, Position][] = [
    [1, 'S'],
    [2, 'OH'],
    [3, 'MB'],
    [4, 'OP'],
    [5, 'OH'],
    [6, 'MB'],
  ];
  const lineup: Record<number, string> = {};
  for (const [slot, pos] of want) {
    const id = take(pos);
    if (id) lineup[slot] = id;
  }
  const libero = byPos('L')[0]?.id ?? null;
  return {
    lineup,
    libero,
    liberoOn: true,
    rotation: 1,
    scenario: 'serve',
    opp: {
      serveType: 'jump',
      serveFrom: 1,
      attackType: 'open',
      attackFrom: 4,
      to: { zone: 5, sub: 'A' },
    },
    plan: {},
    chain: {
      receiver: libero,
      setter: lineup[1] ?? null,
      setType: 'high',
      setTo: { zone: 2, sub: 'C' },
      attacker: lineup[2] ?? null,
      attackShot: 'cross',
      attackTo: { zone: 5, sub: 'A' },
    },
    subs: [],
  };
}

/* ------------------------------------------------------------------ 저장값 검증 (즐겨찾기) */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const oneOf = <T extends string | number>(v: unknown, list: readonly T[], d: T): T =>
  list.includes(v as T) ? (v as T) : d;
const spot = (v: unknown, d: SimSpot): SimSpot =>
  isObj(v) && typeof v.zone === 'number' && v.zone >= 1 && v.zone <= 9
    ? { zone: v.zone, sub: oneOf(v.sub as SimSub, SUBS, 'M') }
    : d;
const spots = (v: unknown): Record<string, SimSpot> => {
  const out: Record<string, SimSpot> = {};
  if (isObj(v))
    for (const [k, x] of Object.entries(v)) if (isObj(x)) out[k] = spot(x, { zone: 1, sub: 'M' });
  return out;
};
const idOrNull = (v: unknown, known: (id: string) => boolean) =>
  typeof v === 'string' && known(v) ? v : null;

/**
 * 저장된 상태를 읽는다. 모르는 선수·값은 기본값으로 (명단이 바뀌어도 깨지지 않게).
 * known = 지금 명단에 있는 선수인지
 */
export function readSimState(
  raw: unknown,
  base: SimState,
  known: (id: string) => boolean,
): SimState {
  if (!isObj(raw)) return base;
  const lineup = { ...base.lineup };
  if (isObj(raw.lineup))
    for (const z of COURT_SLOTS) {
      const id = raw.lineup[z];
      if (typeof id === 'string' && known(id)) lineup[z] = id;
    }
  const opp = isObj(raw.opp) ? raw.opp : {};
  const chain = isObj(raw.chain) ? raw.chain : {};
  const plan: Record<number, SimPlan> = {};
  if (isObj(raw.plan))
    for (const [rot, p] of Object.entries(raw.plan))
      if (isObj(p) && (ROTATION_ORDER as readonly number[]).includes(Number(rot)))
        plan[Number(rot)] = { starts: spots(p.starts), moves: spots(p.moves) };
  return {
    lineup,
    libero: raw.libero === null ? null : (idOrNull(raw.libero, known) ?? base.libero),
    liberoOn: typeof raw.liberoOn === 'boolean' ? raw.liberoOn : base.liberoOn,
    rotation: oneOf(raw.rotation as number, ROTATION_ORDER, 1),
    scenario: oneOf(raw.scenario as SimScenario, ['serve', 'attack'], 'serve'),
    opp: {
      serveType: oneOf(opp.serveType as ServeType, SERVE_TYPES, base.opp.serveType),
      serveFrom: oneOf(opp.serveFrom as number, SERVE_FROM_ZONES, base.opp.serveFrom),
      attackType: oneOf(opp.attackType as AttackType, ATTACK_TYPES, base.opp.attackType),
      attackFrom: oneOf(opp.attackFrom as number, ATTACK_FROM_ZONES, base.opp.attackFrom),
      to: spot(opp.to, base.opp.to),
    },
    plan,
    chain: {
      receiver: idOrNull(chain.receiver, known),
      setter: idOrNull(chain.setter, known),
      setType: oneOf(chain.setType as SetType, SET_TYPES, base.chain.setType),
      setTo: spot(chain.setTo, base.chain.setTo),
      attacker: idOrNull(chain.attacker, known),
      attackShot: oneOf(chain.attackShot as AttackShot, ATTACK_SHOTS, base.chain.attackShot),
      attackTo: spot(chain.attackTo, base.chain.attackTo),
    },
    subs: Array.isArray(raw.subs)
      ? raw.subs.filter(
          (x): x is SimState['subs'][number] =>
            isObj(x) &&
            typeof x.out === 'string' &&
            typeof x.in === 'string' &&
            typeof x.rotation === 'number',
        )
      : [],
  };
}

/* ------------------------------------------------------------------ 공유 즐겨찾기 (public/data/simulation.json) */

/** 저장한 상황 하나. state 는 불러올 때 readSimState 로 검증한다 */
export interface SimFavorite {
  name: string;
  savedAt: string;
  state: unknown;
}

/** 관리자가 반영한 즐겨찾기 묶음 (모든 사용자가 읽는다) */
export interface SimDoc {
  schemaVersion: 1;
  updatedAt: string;
  favorites: SimFavorite[];
}

/** 즐겨찾기 목록 검증: 이름·시각이 있는 항목만 */
export function readSimFavorites(raw: unknown): SimFavorite[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (f): f is Record<string, unknown> =>
        isObj(f) && typeof f.name === 'string' && f.name.trim() !== '',
    )
    .map((f) => ({
      name: String(f.name).trim(),
      savedAt: typeof f.savedAt === 'string' ? f.savedAt : new Date(0).toISOString(),
      state: f.state,
    }));
}

/** 반영할 문서 */
export function makeSimDoc(favorites: SimFavorite[], now: Date): SimDoc {
  return { schemaVersion: 1, updatedAt: now.toISOString(), favorites };
}

/** 두 목록이 같은지 (관리자 화면의 "반영되지 않은 변경") */
export function sameFavorites(a: SimFavorite[], b: SimFavorite[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
