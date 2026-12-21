// 세트 시작 오더 (docs/05 §13.2). 순수 함수.
// 세트를 시작할 때 세터가 선 자리 + 서브/리시브 시작. S6 = P6 서브 시작, R1 = P1 리시브 시작.
import { compareRounds } from './filters';
import { rosterIds, setLineup } from './lineup';
import type { OrientedMatch } from './team';
import type { Filters, Position, Round, TeamRef } from './types';

export interface StartOrder {
  set: number;
  /** 세터 자리 1~6 */
  position: number;
  /** true = 서브로 시작, false = 리시브로 시작 */
  serve: boolean;
  /** 첫 서브를 넣을 때의 세터 자리. 리시브로 시작하면 한 자리 돈 뒤 (R1 → 6). 같으면 서브 순서가 같다 */
  serveOrder: number;
  /** 이 팀이 이긴 세트 (동점으로 기록되면 null) */
  won: boolean | null;
  /** 바로 앞 세트와 서브 순서가 다름. 1세트이거나 앞 세트 기록이 없으면 null */
  changed: boolean | null;
  /** 세트·선발 라인업 필터를 통과한 세트 */
  included: boolean;
}

export interface OrderMatch {
  matchId: string;
  date: string;
  opponent: TeamRef;
  setsWon: [us: number, them: number];
  orders: StartOrder[];
}

export interface ChangeCount {
  changed: number;
  n: number;
}

export interface StartOrderSummary {
  /** 시작 자리별 세트 수, 1~6 순서 */
  positions: { position: number; serve: number; receive: number }[];
  serve: number;
  receive: number;
  /** 앞 세트를 이긴/진 뒤 */
  afterSet: { won: ChangeCount; lost: ChangeCount };
  /** 몇 세트에 들어갈 때 바꿨는지 (2~5세트) */
  bySet: ({ set: number } & ChangeCount)[];
  /** 앞 경기를 이긴/진 뒤 다음 경기 1세트 (앞 경기 1세트와 비교) */
  afterMatch: { won: ChangeCount; lost: ChangeCount };
  /** 날짜순 */
  matches: OrderMatch[];
}

/** 첫 서브를 넣을 때의 세터 자리. 리시브로 시작하면 사이드아웃 뒤 한 자리 돈다 (1 → 6 → 5 …) */
export const firstServePosition = (position: number, serve: boolean): number =>
  serve ? position : ((position + 4) % 6) + 1;

/**
 * 분석 팀(home)의 세트 시작 오더.
 * 변경 여부는 필터와 상관없이 실제 바로 앞 세트와 비교하고, 세는 것은 필터를 통과한 세트만 센다.
 * lineupMatches = 선발 라인업 필터를 통과한 경기 (filterByLineup 결과, 필터가 없으면 matches 와 같다)
 */
export function startOrders(
  matches: OrientedMatch[],
  f: Filters,
  positionOf: (id: string) => Position | undefined,
  lineupMatches: OrientedMatch[] = matches,
): StartOrderSummary {
  const allowed = new Set(
    lineupMatches.flatMap((m) =>
      m.sets
        .filter((s) => !f.sets?.length || f.sets.includes(s.set))
        .map((s) => `${m.matchId}#${s.set}`),
    ),
  );
  const count = (): ChangeCount => ({ changed: 0, n: 0 });
  const add = (c: ChangeCount, changed: boolean) => {
    c.n++;
    if (changed) c.changed++;
  };
  const out: StartOrderSummary = {
    positions: [1, 2, 3, 4, 5, 6].map((position) => ({ position, serve: 0, receive: 0 })),
    serve: 0,
    receive: 0,
    afterSet: { won: count(), lost: count() },
    bySet: [2, 3, 4, 5].map((set) => ({ set, ...count() })),
    afterMatch: { won: count(), lost: count() },
    matches: [],
  };

  let prevMatch: { won: boolean | null; first: StartOrder | undefined } | null = null;
  for (const m of [...matches].sort((a, b) => a.date.localeCompare(b.date))) {
    const idOf = rosterIds(m);
    const orders: StartOrder[] = [];
    for (const set of [...m.sets].sort((a, b) => a.set - b.set)) {
      const first = m.rallies.find((r) => r.set === set.set && r.serveTeam);
      // 세터 = 대표 선발 라인업과 같은 규칙 (포지션 S 가 한 명이면 그 선수, 아니면 기록된 세터 위치)
      const setter = setLineup(m, idOf, set, positionOf)?.slots.S;
      const at = set.startingLineup.home.findIndex((n) => idOf.get(n) === setter) + 1;
      const position = at || set.startingRotation.home;
      if (!first || position < 1 || position > 6) continue;
      const serve = first.serveTeam === 'home';
      const serveOrder = firstServePosition(position, serve);
      const prev = orders.find((o) => o.set === set.set - 1);
      const [us, them] = set.score;
      const o: StartOrder = {
        set: set.set,
        position,
        serve,
        serveOrder,
        won: us === them ? null : us > them,
        changed: prev ? prev.serveOrder !== serveOrder : null,
        included: allowed.has(`${m.matchId}#${set.set}`),
      };
      orders.push(o);
      if (!o.included) continue;

      const pos = out.positions[position - 1]!;
      if (serve) pos.serve++;
      else pos.receive++;
      out[serve ? 'serve' : 'receive']++;
      if (prev && o.changed !== null) {
        if (prev.won !== null) add(out.afterSet[prev.won ? 'won' : 'lost'], o.changed);
        const by = out.bySet.find((x) => x.set === o.set);
        if (by) add(by, o.changed);
      }
    }

    const first = orders.find((o) => o.set === 1);
    if (prevMatch?.first && first?.included && prevMatch.won !== null)
      add(
        out.afterMatch[prevMatch.won ? 'won' : 'lost'],
        prevMatch.first.serveOrder !== first.serveOrder,
      );
    prevMatch = { won: m.won, first };
    if (orders.some((o) => o.included))
      out.matches.push({
        matchId: m.matchId,
        date: m.date,
        opponent: m.opponent,
        setsWon: m.setsWon,
        orders,
      });
  }
  return out;
}

/* ------------------------------------------------------------------ 라인업시트 */

export interface SheetRow {
  set: number;
  /** 보고 있는 팀 / 상대 팀의 그 세트 오더 (기록이 없으면 undefined) */
  us: StartOrder | undefined;
  them: StartOrder | undefined;
}

export interface SheetBox {
  round: Round | null;
  /** 아직 없는 경기(빈 라운드)는 null */
  match: OrderMatch | null;
  rows: SheetRow[];
}

export interface SheetGroup {
  /** 상대팀 대표 코드 */
  opponent: string;
  boxes: SheetBox[];
}

/** 라인업시트 한 줄에 놓는 라운드 수 */
export const SHEET_COLUMNS = 3;

/**
 * 라인업시트: 상대팀별로 묶고 라운드 순으로 놓는다.
 * us/them = 같은 경기들을 두 팀 관점으로 센 startOrders 결과. rounds = 빈 칸을 만들 정규 라운드
 * (고른 라운드가 있으면 그것만, 없으면 줄이 꽉 차게 1 ~ 3의 배수).
 * 같은 상대·같은 라운드 경기가 둘 이상이면(여러 시즌 등) 빈 칸 없이 날짜순.
 * 묶음은 상대팀 이름(nameOf)순, first(대표 코드)와의 묶음만 맨 위.
 */
export function orderSheet(
  us: OrderMatch[],
  them: OrderMatch[],
  roundOf: (matchId: string) => Round | null,
  canonical: (code: string) => string,
  {
    selected,
    first,
    nameOf = (code) => code,
  }: { selected?: Round[]; first?: string; nameOf?: (code: string) => string } = {},
): SheetGroup[] {
  const other = new Map(them.map((m) => [m.matchId, m]));
  const groups = new Map<string, SheetBox[]>();
  let maxRound = 0;
  for (const m of us) {
    const round = roundOf(m.matchId);
    if (typeof round === 'number') maxRound = Math.max(maxRound, round);
    const opp = other.get(m.matchId)?.orders ?? [];
    const box: SheetBox = {
      round,
      match: m,
      rows: [1, 2, 3, 4, 5].map((set) => ({
        set,
        us: m.orders.find((o) => o.set === set),
        them: opp.find((o) => o.set === set),
      })),
    };
    const code = canonical(m.opponent.code);
    groups.set(code, [...(groups.get(code) ?? []), box]);
  }
  const slots: Round[] = selected?.length
    ? selected.filter((r) => typeof r === 'number')
    : Array.from(
        { length: Math.ceil(maxRound / SHEET_COLUMNS) * SHEET_COLUMNS },
        (_, i): Round => i + 1,
      );
  const ordered = [...groups].sort(
    ([a], [b]) => Number(b === first) - Number(a === first) || nameOf(a).localeCompare(nameOf(b)),
  );
  return ordered.map(([opponent, boxes]) => {
    const rounds = boxes.map((b) => b.round);
    if (rounds.includes(null) || new Set(rounds).size < rounds.length) return { opponent, boxes };
    const empty = slots
      .filter((r) => !rounds.includes(r))
      .map((round): SheetBox => ({ round, match: null, rows: [] }));
    return {
      opponent,
      boxes: [...boxes, ...empty].sort((a, b) => compareRounds(a.round!, b.round!)),
    };
  });
}
