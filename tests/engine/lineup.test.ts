// 대표 선발 라인업 (docs/05 §13.1)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildMatchDoc } from '../../src/engine/build';
import {
  assignLineup,
  filterByLineup,
  lineupCombos,
  lineupKey,
  parseLineupKey,
  rotateToSetter,
} from '../../src/engine/lineup';
import { orientMatch, teamSummary } from '../../src/engine/team';
import type { Position } from '../../src/engine/types';

const doc = buildMatchDoc({
  source: readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8'),
  fileName: 'x.vsm',
  competitionId: 'c',
});

describe('assignLineup', () => {
  // 선수 ID = 포지션 이름 + 번호
  const pos = (id: string) => id.replace(/\d+$/, '') as Position;

  it('세터를 1번 자리로: 다른 선수의 순서는 그대로', () => {
    expect([1, 2, 3, 4, 5, 6].map((p) => rotateToSetter(p, 3))).toEqual([5, 6, 1, 2, 3, 4]);
  });

  it('표준 배치 (세터 4번 자리에서 시작해도 같은 결과)', () => {
    // 세터 1번 기준: 1 S, 2 OH1, 3 MB1, 4 OP, 5 OH2, 6 MB2 → 세 칸 돌려 세터가 4번
    const lineup = ['OH2', 'MB2', 'S', 'OH1', 'MB1', 'OP'];
    expect(assignLineup(lineup, 3, () => undefined)).toEqual({
      slots: { S: 'S', OHf: 'OH1', MBf: 'MB1', OP: 'OP', OHb: 'OH2', MBb: 'MB2' },
      byPosition: false,
    });
    expect(assignLineup(lineup, 3, pos)!.byPosition).toBe(true);
    expect(assignLineup(lineup, 3, pos)!.slots).toEqual(
      assignLineup(lineup, 3, () => undefined)!.slots,
    );
  });

  it('비표준 배치 OP OH MB / MB OH S 는 포지션 기준', () => {
    // 자리: 1 S, 2 MB1, 3 OH1, 4 OP, 5 MB2, 6 OH2
    const lineup = ['S', 'MB1', 'OH1', 'OP', 'MB2', 'OH2'];
    expect(assignLineup(lineup, 1, pos)).toEqual({
      slots: { S: 'S', OP: 'OP', OHf: 'OH1', OHb: 'OH2', MBf: 'MB1', MBb: 'MB2' },
      byPosition: true,
    });
  });

  it('자리는 상관없고 순서가 중요: OH 두 명의 순서가 바뀌면 앞·뒤도 바뀐다', () => {
    const a = assignLineup(['S', 'MB1', 'OH1', 'OP', 'MB2', 'OH2'], 1, pos)!;
    const b = assignLineup(['S', 'MB1', 'OH2', 'OP', 'MB2', 'OH1'], 1, pos)!;
    expect([a.slots.OHf, a.slots.OHb]).toEqual(['OH1', 'OH2']);
    expect([b.slots.OHf, b.slots.OHb]).toEqual(['OH2', 'OH1']);
  });

  it('포지션 구성이 맞지 않으면 자리 기준, S 가 한 명이면 기록된 세터 위치보다 우선', () => {
    const lineup = ['S', 'OH1', 'MB1', 'OH3', 'OH2', 'MB2'];
    expect(assignLineup(lineup, 1, pos)).toMatchObject({ byPosition: false, slots: { OP: 'OH3' } });
    // setterAt 이 3(MB1) 으로 잘못 기록돼도 S 를 세터로
    expect(assignLineup(['S', 'OH1', 'MB1', 'OP', 'OH2', 'MB2'], 3, pos)!.slots.S).toBe('S');
  });
});

describe('lineupCombos (기준 경기)', () => {
  const run = (side: 'home' | 'away', sets?: number[]) => {
    const m = orientMatch(doc, side);
    const p = new Map(m.rosters.home.map((x) => [x.id, x.position]));
    return lineupCombos([m], sets ? { sets } : {}, (id) => p.get(id));
  };

  it('현대: 4세트 중 2세트가 같은 조합 (50%), MB 쌍으로 나눈다', () => {
    const r = run('home');
    expect(r.totalSets).toBe(4);
    expect(r.combos.map((c) => [c.s, c.op, c.ohFront, c.ohBack, c.sets, c.pct])).toEqual([
      ['HYUN26:LJH-01', 'HYUN26:KMG-97', 'HYUN26:HDS-01', 'HYUN26:LLM-90', 2, 50],
      ['HYUN26:BJS-06', 'HYUN26:KMG-97', 'HYUN26:HDS-01', 'HYUN26:LSJ-00', 1, 25],
      ['HYUN26:BJS-06', 'HYUN26:KMG-97', 'HYUN26:HDS-01', 'HYUN26:LLM-90', 1, 25],
    ]);
    expect(r.combos[0]!.mbs).toEqual([
      { mbFront: 'HYUN26:CMH-88', mbBack: 'HYUN26:KJY-02', sets: 2, pct: 50 },
    ]);
    // MB % 합 = 조합 %
    for (const c of r.combos) expect(c.mbs.reduce((s, x) => s + x.sets, 0)).toBe(c.sets);
  });

  it('톈진: 2세트 setterAt 기록이 OP 자리여도 S(#9) 기준으로 1세트와 같은 조합', () => {
    const r = run('away');
    expect(r.combos[0]).toMatchObject({
      s: 'TJ:TJ-09',
      op: 'TJ:TJ-02',
      sets: 2,
      pct: 50,
      bySlotSets: 0,
    });
  });

  it('세트 필터', () => {
    expect(run('home', [4]).combos.map((c) => [c.s, c.sets, c.pct])).toEqual([
      ['HYUN26:BJS-06', 1, 100],
    ]);
  });
});

describe('filterByLineup (선발 라인업 필터)', () => {
  for (const side of ['home', 'away'] as const) {
    it(`${side}: 조합별로 나눈 세트·랠리를 합치면 전체와 같다`, () => {
      const m = orientMatch(doc, side);
      const p = new Map(m.rosters.home.map((x) => [x.id, x.position]));
      const pos = (id: string) => p.get(id);
      const all = teamSummary([m], {});
      const parts = lineupCombos([m], {}, pos).combos.map((c) => {
        const s = teamSummary(filterByLineup([m], lineupKey(c), pos), {});
        expect(s.sets).toBe(c.sets);
        return s;
      });
      const sum = (f: (s: typeof all) => number) => parts.reduce((a, s) => a + f(s), 0);
      expect(sum((s) => s.sets)).toBe(all.sets);
      expect(sum((s) => s.rallies.length)).toBe(all.rallies.length);
      expect(sum((s) => s.sideout.n)).toBe(all.sideout.n);
      expect(sum((s) => s.box.attack.n)).toBe(all.box.attack.n);
    });
  }

  it('세트 필터와 함께 쓰면 둘 다 맞는 세트만, 없는 조합이면 경기가 빠진다', () => {
    const m = orientMatch(doc, 'home');
    const p = new Map(m.rosters.home.map((x) => [x.id, x.position]));
    const pos = (id: string) => p.get(id);
    const key = lineupKey(lineupCombos([m], { sets: [4] }, pos).combos[0]!);
    const only = filterByLineup([m], key, pos);
    expect(only[0]!.rallies.every((r) => r.set === 4)).toBe(true);
    expect(teamSummary(only, { sets: [4] }).sets).toBe(1);
    expect(teamSummary(only, { sets: [1] }).sets).toBe(0);
    expect(filterByLineup([m], 'A:1|A:2|A:3|A:4', pos)).toEqual([]);
  });

  it('키 왕복, 잘못된 키는 null', () => {
    const c = { s: 'A:1', op: 'A:#2', ohFront: 'A:3', ohBack: 'A:4' };
    expect(parseLineupKey(lineupKey(c))).toEqual(c);
    expect(parseLineupKey('A:1|A:2|A:3')).toBeNull();
    expect(parseLineupKey('x|A:2|A:3|A:4')).toBeNull();
  });
});
