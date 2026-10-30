// 전술 시뮬레이션 상태 계산 (engine/simulation.ts)
import { describe, expect, it } from 'vitest';
import {
  chainSegments,
  courtLineup,
  defaultSimState,
  readSimState,
  rotateLineup,
  setterSlot,
  substitute,
  withPlan,
} from '../../src/engine/simulation';
import type { PlayerMeta, Position } from '../../src/engine/types';

const P = (id: string, position: Position, sets = 0): PlayerMeta => ({
  id,
  code: id,
  shirtNumber: Number(id.replace(/\D/g, '')) || 0,
  name: id,
  positionCode: null,
  position,
  isForeign: false,
  isLibero: position === 'L',
  profile: { sets, attacks: 0, receptions: 0, digs: 0, quick: 0, left: 0, middle: 0, right: 0 },
});

const roster = [
  P('S1', 'S', 50),
  P('S2', 'S', 5),
  P('OH1', 'OH', 30),
  P('OH2', 'OH', 20),
  P('OH3', 'OH', 1),
  P('MB1', 'MB', 10),
  P('MB2', 'MB', 9),
  P('OP1', 'OP', 8),
  P('L1', 'L', 3),
];
const pos = (id: string) => roster.find((p) => p.id === id)?.position;
const lineup = { 1: 'S1', 2: 'OH1', 3: 'MB1', 4: 'OP1', 5: 'OH2', 6: 'MB2' };

describe('rotateLineup', () => {
  it('P1 은 그대로, P6 은 한 번 돈다 (2→1, 1→6, 6→5 …)', () => {
    expect(rotateLineup(lineup, 1)).toEqual(lineup);
    expect(rotateLineup(lineup, 6)).toEqual({
      1: 'OH1',
      6: 'S1',
      5: 'MB2',
      4: 'OH2',
      3: 'OP1',
      2: 'MB1',
    });
  });
  it('세터 위치 순서 P1 → P6 → P5 → P4 → P3 → P2: 로테이션 = 세터 자리', () => {
    for (const r of [1, 6, 5, 4, 3, 2]) {
      const z = rotateLineup(lineup, r);
      expect(Number(Object.keys(z).find((k) => z[Number(k)] === 'S1'))).toBe(r);
    }
  });
});

describe('courtLineup', () => {
  it('리베로 자동 교대: 후위 MB 만', () => {
    const base = { lineup, libero: 'L1', liberoOn: true, rotation: 1 };
    const c = courtLineup(base, pos);
    expect(c[6]).toBe('L1'); // 후위 MB2
    expect(c[3]).toBe('MB1'); // 전위 MB 는 그대로
    expect(courtLineup({ ...base, liberoOn: false }, pos)[6]).toBe('MB2');
    expect(setterSlot(c, pos)).toBe(1);
  });
});

describe('substitute', () => {
  it('들어온 선수가 자리·모든 로테이션 위치·담당을 이어받고 기록이 남는다', () => {
    let s = defaultSimState(roster);
    s = withPlan(s, (p) => ({ ...p, moves: { ...p.moves, OH1: { zone: 4, sub: 'D' } } }));
    s = { ...s, chain: { ...s.chain, attacker: 'OH1' } };
    const after = substitute(s, 'OH1', 'OH3');
    expect(Object.values(after.lineup)).toContain('OH3');
    expect(Object.values(after.lineup)).not.toContain('OH1');
    expect(after.plan[1]!.moves.OH3).toEqual({ zone: 4, sub: 'D' });
    expect(after.plan[1]!.moves.OH1).toBeUndefined();
    expect(after.chain.attacker).toBe('OH3');
    expect(after.subs).toEqual([{ out: 'OH1', in: 'OH3', rotation: 1 }]);
    // 원래 상태는 바뀌지 않는다
    expect(s.chain.attacker).toBe('OH1');
  });
});

describe('defaultSimState', () => {
  it('포지션별로 기록이 많은 선수: 1 S, 2 OH, 3 MB, 4 OP, 5 OH, 6 MB, 리베로', () => {
    const s = defaultSimState(roster);
    expect(s.lineup).toEqual({ 1: 'S1', 2: 'OH1', 3: 'MB1', 4: 'OP1', 5: 'OH2', 6: 'MB2' });
    expect(s.libero).toBe('L1');
  });
});

describe('chainSegments', () => {
  it('리시브 ①② · 세트 ②③ · 공격 ③④', () => {
    const chain = defaultSimState(roster).chain;
    expect([...chainSegments({ ...chain, receiver: 'X' }, 'X')].sort()).toEqual([1, 2]);
    expect([...chainSegments({ ...chain, setter: 'X', attacker: 'X' }, 'X')].sort()).toEqual([
      2, 3, 4,
    ]);
    expect(chainSegments(chain, 'nobody').size).toBe(0);
  });
});

describe('readSimState (즐겨찾기 불러오기)', () => {
  const base = defaultSimState(roster);
  const known = (id: string) => roster.some((p) => p.id === id);
  it('저장한 값을 그대로 읽는다 (중앙 세부구역 포함)', () => {
    const saved = withPlan({ ...base, rotation: 5, scenario: 'attack' as const }, (p) => ({
      ...p,
      starts: { S1: { zone: 1, sub: 'M' } },
    }));
    const back = readSimState(JSON.parse(JSON.stringify(saved)), base, known);
    expect(back.rotation).toBe(5);
    expect(back.scenario).toBe('attack');
    expect(back.plan[5]!.starts.S1).toEqual({ zone: 1, sub: 'M' });
  });
  it('모르는 선수·값은 기본값 (명단이 바뀌어도 깨지지 않게)', () => {
    const back = readSimState(
      {
        lineup: { 1: 'GONE' },
        rotation: 9,
        opp: { serveType: 'rocket', to: { zone: 12 } },
        chain: { setter: 'GONE' },
      },
      base,
      known,
    );
    expect(back.lineup[1]).toBe(base.lineup[1]);
    expect(back.rotation).toBe(1);
    expect(back.opp.serveType).toBe(base.opp.serveType);
    expect(back.opp.to).toEqual(base.opp.to);
    expect(back.chain.setter).toBeNull();
    expect(readSimState('garbage', base, known)).toBe(base);
  });
});
