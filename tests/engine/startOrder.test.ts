// 세트 시작 오더 (docs/05 §13.2)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildMatchDoc } from '../../src/engine/build';
import { firstServePosition, orderSheet, startOrders } from '../../src/engine/startOrder';
import { orientMatch, type OrientedMatch } from '../../src/engine/team';
import type { Rally } from '../../src/engine/types';

const doc = buildMatchDoc({
  source: readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8'),
  fileName: 'x.vsm',
  competitionId: 'c',
});
const base = orientMatch(doc, 'home');

/** 'S6+' = P6 서브 시작·이긴 세트, 'R1-' = P1 리시브 시작·진 세트 */
function match(day: number, sets: string[], won: boolean | null): OrientedMatch {
  return {
    ...base,
    matchId: `m${day}`,
    date: `2026-10-0${day}T06:00:00.000Z`,
    won,
    setsPlayed: sets.length,
    sets: sets.map((s, i) => ({
      set: i + 1,
      score: s[2] === '+' ? [25, 20] : [20, 25],
      startingRotation: { home: Number(s[1]), away: 1 },
      startingLineup: { home: [], away: [] },
    })),
    rallies: sets.map((s, i): Rally => ({
      ...base.rallies[0]!,
      set: i + 1,
      serveTeam: s[0] === 'S' ? 'home' : 'away',
    })),
  };
}
const none = () => undefined;

describe('startOrders', () => {
  it('리시브로 시작하면 한 자리 돈 뒤 첫 서브', () => {
    expect([1, 2, 3, 4, 5, 6].map((p) => firstServePosition(p, false))).toEqual([6, 1, 2, 3, 4, 5]);
    expect(firstServePosition(6, true)).toBe(6);
  });

  it('S6 → R1 은 같은 오더, S6 → R6 은 변경. 이긴/진 세트 뒤와 세트 번호별로 센다', () => {
    const r = startOrders([match(1, ['S6+', 'R1-', 'S6+', 'R6+'], true)], {}, none);
    expect(r.matches[0]!.orders.map((o) => o.changed)).toEqual([null, false, false, true]);
    expect(r.afterSet).toEqual({ won: { changed: 1, n: 2 }, lost: { changed: 0, n: 1 } });
    expect(r.bySet.map((b) => [b.changed, b.n])).toEqual([
      [0, 1],
      [0, 1],
      [1, 1],
      [0, 0],
    ]);
    expect([r.serve, r.receive]).toEqual([2, 2]);
    expect(r.positions[5]).toEqual({ position: 6, serve: 2, receive: 1 });
  });

  it('경기 뒤: 날짜순 앞 경기 1세트와 비교, 미확정 경기 다음은 뺀다', () => {
    const r = startOrders(
      [
        match(3, ['S2+'], null),
        match(1, ['S6+'], true),
        match(2, ['R1-'], false),
        match(4, ['S5+'], true),
      ],
      {},
      none,
    );
    expect(r.afterMatch).toEqual({ won: { changed: 0, n: 1 }, lost: { changed: 1, n: 1 } });
  });

  it('세트 필터: 변경 여부는 실제 앞 세트와 비교하고, 고른 세트만 센다', () => {
    const r = startOrders([match(1, ['S6+', 'S1-', 'S1+'], true)], { sets: [2] }, none);
    expect(r.serve).toBe(1);
    expect(r.afterSet).toEqual({ won: { changed: 1, n: 1 }, lost: { changed: 0, n: 0 } });
    expect(r.matches[0]!.orders.map((o) => o.included)).toEqual([false, true, false]);
  });

  it('기준 경기: 양 팀 모두 4세트, 서브 시작은 세트마다 한 팀만, 승패는 반대', () => {
    const run = (side: 'home' | 'away') => {
      const m = orientMatch(doc, side);
      const p = new Map(m.rosters.home.map((x) => [x.id, x.position]));
      return startOrders([m], {}, (id) => p.get(id)).matches[0]!.orders;
    };
    const h = run('home');
    const a = run('away');
    expect(h).toHaveLength(4);
    h.forEach((o, i) => {
      expect(a[i]!.serve).toBe(!o.serve);
      expect(a[i]!.won).toBe(!o.won);
    });
  });
});

describe('orderSheet (라인업시트)', () => {
  const us = startOrders([match(1, ['S6+', 'R1-'], true), match(2, ['R2-'], false)], {}, none);
  const them = startOrders([match(1, ['R3-', 'S3+'], false), match(2, ['S4+'], true)], {}, none);
  const same = (c: string) => c;

  it('상대팀별로 묶고, 없는 라운드는 빈 칸으로 한 줄(3개)을 채운다', () => {
    const [g, ...rest] = orderSheet(us.matches, them.matches, (id) => (id === 'm1' ? 1 : 2), same);
    expect(rest).toEqual([]);
    expect(g!.opponent).toBe('TJ');
    expect(g!.boxes.map((b) => [b.round, b.match?.matchId ?? null])).toEqual([
      [1, 'm1'],
      [2, 'm2'],
      [3, null],
    ]);
    const [first, second, third] = g!.boxes[0]!.rows;
    expect([first!.us!.position, first!.them!.position]).toEqual([6, 3]);
    expect([second!.us!.won, second!.them!.won]).toEqual([false, true]);
    expect(third).toEqual({ set: 3, us: undefined, them: undefined });
  });

  it('first 로 준 상대팀 묶음이 맨 위, 나머지는 이름순', () => {
    const vs = (day: number, code: string) => ({
      ...match(day, ['S6+'], true),
      opponent: { ...base.opponent, code },
    });
    const { matches } = startOrders([vs(1, 'B'), vs(2, 'A'), vs(3, 'H')], {}, none);
    const order = (first?: string) =>
      orderSheet(matches, [], () => 1, same, { first }).map((g) => g.opponent);
    expect(order('H')).toEqual(['H', 'A', 'B']);
    expect(order('X')).toEqual(['A', 'B', 'H']);
    const nameOf = (c: string) => ({ A: '하', B: '가', H: '나' })[c]!;
    expect(
      orderSheet(matches, [], () => 1, same, { first: 'H', nameOf }).map((g) => g.opponent),
    ).toEqual(['H', 'B', 'A']);
  });

  it('고른 라운드만, 라운드가 겹치거나 없으면 빈 칸 없이 날짜순', () => {
    const one = us.matches.slice(0, 1);
    expect(orderSheet(one, [], () => 4, same, { selected: [4] })[0]!.boxes).toHaveLength(1);
    for (const r of [1, null])
      expect(
        orderSheet(us.matches, them.matches, () => r, same)[0]!.boxes.map((b) => b.match!.matchId),
      ).toEqual(['m1', 'm2']);
  });
});
