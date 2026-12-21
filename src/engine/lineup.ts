// 대표 선발 라인업 (docs/05 §13.1). 순수 함수.
// 세트마다 선발 6명을 세터가 1번 자리에 오게 돌리고, 표준 배치(4 OP · 3 MB · 2 OH / 5 OH · 6 MB · 1 S)로
// 자리를 정한 뒤 (S, OP, 전위 OH, 후위 OH) 조합별 세트 비율, 그 안에서 MB 쌍별 비율을 센다.
import { pct } from './round';
import type { OrientedMatch } from './team';
import type { Filters, Position } from './types';

/** 표준 배치의 자리 (세터 1번 기준) */
export type LineupSlot = 'S' | 'OP' | 'OHf' | 'OHb' | 'MBf' | 'MBb';

/** 표준 배치: 자리 번호 → 역할 */
export const STANDARD_SLOTS: Record<number, LineupSlot> = {
  1: 'S',
  2: 'OHf',
  3: 'MBf',
  4: 'OP',
  5: 'OHb',
  6: 'MBb',
};

/** 세터가 setterAt 자리일 때 자리 p 를 세터 1번 기준 자리로 */
export const rotateToSetter = (p: number, setterAt: number): number => ((p - setterAt + 6) % 6) + 1;

export interface SetLineup {
  /** 역할 → 선수 ID */
  slots: Record<LineupSlot, string>;
  /** true = 포지션 기준 배정, false = 자리 기준 (포지션 구성이 맞지 않음) */
  byPosition: boolean;
}

/**
 * 한 세트의 선발을 표준 배치 역할로 나눈다.
 * lineup = [P1..P6] 선수 ID, setterAt = 기록된 세터 자리 (1~6), positionOf = 선수 포지션.
 * 세터: 선발에 포지션 S 가 정확히 한 명이면 그 선수, 아니면 setterAt 자리 선수
 */
export function assignLineup(
  lineup: string[],
  setterAt: number,
  positionOf: (id: string) => Position | undefined,
): SetLineup | null {
  if (lineup.length !== 6 || setterAt < 1 || setterAt > 6) return null;
  const setters = lineup.flatMap((id, i) => (positionOf(id) === 'S' ? [i + 1] : []));
  const sAt = setters.length === 1 ? setters[0]! : setterAt;
  // 세터 1번 기준 자리 → 선수
  const at = new Map<number, string>();
  lineup.forEach((id, i) => at.set(rotateToSetter(i + 1, sAt), id));

  const bySlot = Object.fromEntries(
    Object.entries(STANDARD_SLOTS).map(([p, slot]) => [slot, at.get(Number(p))!]),
  ) as Record<LineupSlot, string>;

  // 포지션 기준: 세터를 뺀 5명이 OP 1 · OH 2 · MB 2 일 때
  const others = [2, 3, 4, 5, 6].map((p) => ({ p, id: at.get(p)!, pos: positionOf(at.get(p)!) }));
  const of = (pos: Position) => others.filter((o) => o.pos === pos);
  const op = of('OP');
  const oh = of('OH');
  const mb = of('MB');
  if (op.length !== 1 || oh.length !== 2 || mb.length !== 2)
    return { slots: bySlot, byPosition: false };

  // 서 있는 자리는 상관없고 서로간의 순서만 본다: 세터 다음 2→6 순서로 먼저 나오는 선수가 앞(f).
  // (전위 2·3·4 가 후위 5·6 보다 항상 먼저이므로 "전위가 앞"과 같다)
  const pair = (xs: typeof others): [string, string] => [xs[0]!.id, xs[1]!.id];
  const [ohf, ohb] = pair(oh);
  const [mbf, mbb] = pair(mb);
  return {
    slots: { S: at.get(1)!, OP: op[0]!.id, OHf: ohf, OHb: ohb, MBf: mbf, MBb: mbb },
    byPosition: true,
  };
}

/** 선발 조합 키: S|OP|전위 OH|후위 OH 선수 ID. 필터 값과 URL 에 쓴다 */
export const lineupKey = (c: Pick<LineupCombo, 's' | 'op' | 'ohFront' | 'ohBack'>): string =>
  [c.s, c.op, c.ohFront, c.ohBack].join('|');

/** 키 → 선수 ID 4개. 형식이 맞지 않으면 null */
export function parseLineupKey(
  key: string,
): Pick<LineupCombo, 's' | 'op' | 'ohFront' | 'ohBack'> | null {
  const ids = key.split('|');
  if (ids.length !== 4 || ids.some((id) => !/^[^:]+:.+$/.test(id))) return null;
  return { s: ids[0]!, op: ids[1]!, ohFront: ids[2]!, ohBack: ids[3]! };
}

type SetOf = OrientedMatch['sets'][number];

/** 한 세트의 분석 팀(home) 선발 배정. 선발 기록이 맞지 않으면 null */
export function setLineup(
  m: OrientedMatch,
  idOf: Map<number, string>,
  set: SetOf,
  positionOf: (id: string) => Position | undefined,
): SetLineup | null {
  const ids = set.startingLineup.home.map((n) => idOf.get(n) ?? `${m.team.code}:#${n}`);
  return assignLineup(ids, set.startingRotation.home, positionOf);
}

/** 분석 팀의 그 경기 등번호 → 선수 ID */
export const rosterIds = (m: OrientedMatch) =>
  new Map(m.rosters.home.map((p) => [p.shirtNumber, p.id]));

/**
 * 선발 라인업 필터: 분석 팀(home)이 그 조합으로 시작한 세트만 남긴다 (세트 단위, 세트 중 교체는 그대로 포함).
 * 맞는 세트가 없는 경기는 뺀다.
 */
export function filterByLineup(
  matches: OrientedMatch[],
  key: string,
  positionOf: (id: string) => Position | undefined,
): OrientedMatch[] {
  return matches.flatMap((m) => {
    const idOf = rosterIds(m);
    const sets = m.sets.filter((set) => {
      const a = setLineup(m, idOf, set, positionOf);
      if (!a) return false;
      const { S, OP, OHf, OHb } = a.slots;
      return lineupKey({ s: S, op: OP, ohFront: OHf, ohBack: OHb }) === key;
    });
    if (!sets.length) return [];
    const nos = new Set(sets.map((s) => s.set));
    return [
      { ...m, sets, setsPlayed: sets.length, rallies: m.rallies.filter((r) => nos.has(r.set)) },
    ];
  });
}

export interface MbPairLine {
  mbFront: string;
  mbBack: string;
  sets: number;
  /** 전체 세트 대비 % */
  pct: number | null;
}

export interface LineupCombo {
  s: string;
  op: string;
  ohFront: string;
  ohBack: string;
  sets: number;
  /** 전체 세트 대비 % */
  pct: number | null;
  /** 이 조합 안 MB 쌍 (세트 수 내림차순) */
  mbs: MbPairLine[];
  /** 자리 기준으로 배정한 세트 수 (포지션 구성이 맞지 않은 세트) */
  bySlotSets: number;
}

export interface LineupSummary {
  /** 선발을 셀 수 있었던 세트 수 */
  totalSets: number;
  combos: LineupCombo[];
}

/** 분석 팀(home) 의 대표 선발 라인업. 세트 필터만 적용 */
export function lineupCombos(
  matches: OrientedMatch[],
  f: Filters,
  positionOf: (id: string) => Position | undefined,
): LineupSummary {
  const acc = new Map<
    string,
    LineupCombo & { last: string; mbMap: Map<string, MbPairLine & { last: string }> }
  >();
  let total = 0;
  for (const m of matches) {
    const idOf = rosterIds(m);
    for (const set of m.sets) {
      if (f.sets?.length && !f.sets.includes(set.set)) continue;
      const a = setLineup(m, idOf, set, positionOf);
      if (!a) continue;
      total++;
      const order = `${m.date}#${set.set}`;
      const { S, OP, OHf, OHb, MBf, MBb } = a.slots;
      const key = lineupKey({ s: S, op: OP, ohFront: OHf, ohBack: OHb });
      let c = acc.get(key);
      if (!c) {
        c = {
          s: S,
          op: OP,
          ohFront: OHf,
          ohBack: OHb,
          sets: 0,
          pct: null,
          mbs: [],
          bySlotSets: 0,
          last: '',
          mbMap: new Map(),
        };
        acc.set(key, c);
      }
      c.sets++;
      if (!a.byPosition) c.bySlotSets++;
      if (order > c.last) c.last = order;
      const mk = `${MBf}|${MBb}`;
      let mbl = c.mbMap.get(mk);
      if (!mbl) {
        mbl = { mbFront: MBf, mbBack: MBb, sets: 0, pct: null, last: '' };
        c.mbMap.set(mk, mbl);
      }
      mbl.sets++;
      if (order > mbl.last) mbl.last = order;
    }
  }
  const byCount = <T extends { sets: number; last: string }>(a: T, b: T) =>
    b.sets - a.sets || b.last.localeCompare(a.last);
  const combos: LineupCombo[] = [...acc.values()].sort(byCount).map((c) => ({
    s: c.s,
    op: c.op,
    ohFront: c.ohFront,
    ohBack: c.ohBack,
    sets: c.sets,
    pct: pct(c.sets, total),
    mbs: [...c.mbMap.values()].sort(byCount).map((x) => ({
      mbFront: x.mbFront,
      mbBack: x.mbBack,
      sets: x.sets,
      pct: pct(x.sets, total),
    })),
    bySlotSets: c.bySlotSets,
  }));
  return { totalSets: total, combos };
}
