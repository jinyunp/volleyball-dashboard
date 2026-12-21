// 팀·선수 누적 (docs/05 §13). 원정 쪽으로 돌린 결과 = 기준값 원정 값으로 검증
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setterDistribution } from '../../src/engine/analysis/setterDistribution';
import { buildMatchDoc } from '../../src/engine/build';
import { phaseSplit } from '../../src/engine/stats/phase';
import { sideoutBreak } from '../../src/engine/stats/sideout';
import { clutch } from '../../src/engine/stats/clutch';
import {
  attackByBlockerCount,
  attackByCombination,
  FOCUS,
  focusPlayer,
  orientMatch,
  orientRallies,
  playerSummary,
  quickAttack,
  receivers,
  serveLandingZones,
  setterCallUsage,
  recentForm,
  teamSummary,
} from '../../src/engine/team';
import { fakeMatch } from './helpers/fakeMatches';

const doc = buildMatchDoc({
  source: readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8'),
  fileName: 'x.vsm',
  competitionId: 'c',
});
const golden = JSON.parse(readFileSync('tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json', 'utf8'));

describe('orientRallies: 원정 팀을 home 으로', () => {
  const R = orientRallies(doc.rallies, 'away');
  it('기준값 원정 값 = 뒤집은 home 값', () => {
    expect(sideoutBreak(R).home).toEqual(golden.sideoutBreak.away);
    expect(phaseSplit(R).home).toEqual(golden.phase.away);
    expect(clutch(R).home).toEqual(golden.clutch.away);
    expect(setterDistribution(R).home).toEqual(golden.setterDistribution.away);
  });
  it('점수·승자·서브팀도 뒤집힌다', () => {
    expect(R[0]!.scoreAfter).toEqual([...doc.rallies[0]!.scoreAfter].reverse());
    expect(R[0]!.winner).not.toBe(doc.rallies[0]!.winner);
    expect(orientRallies(doc.rallies, 'home')).toBe(doc.rallies);
  });
});

describe('recentForm', () => {
  it('최근 n 경기만 날짜순, 세트 차와 승패 수 (미확정은 세지 않는다)', () => {
    const base = orientMatch(doc, 'home');
    const m = (day: number, won: boolean | null, setsWon: [number, number]) => ({
      ...base,
      matchId: `m${day}`,
      date: `2026-10-0${day}T06:00:00.000Z`,
      won,
      setsWon,
    });
    const r = recentForm(
      [m(4, null, [2, 2]), m(1, true, [3, 0]), m(3, false, [1, 3]), m(2, true, [3, 2])],
      3,
    );
    expect([r.won, r.lost]).toEqual([1, 1]);
    expect(r.matches.map((x) => [x.matchId, x.diff])).toEqual([
      ['m2', 1],
      ['m3', -2],
      ['m4', 0],
    ]);
  });
});

describe('teamSummary', () => {
  it('한 경기 = 그 경기 팀 통계 (TIANJIN = 원정)', () => {
    const s = teamSummary([orientMatch(doc, 'away')], {});
    expect(s.box.attack).toEqual(golden.teams.away.attack);
    expect(s.box.reception).toEqual(golden.teams.away.reception);
    expect(s.sideout).toEqual(golden.sideoutBreak.away.sideout);
    expect(s.rotations).toEqual(golden.sideoutBreak.away.rotations);
    expect(s.trend).toHaveLength(1);
    expect(s.trend[0]!.opponent.code).toBe('HYUN26');
  });

  it('두 경기 합산 (홈 경기 + 원정 경기), 로테이션 필터는 분석 팀 기준', () => {
    const a = fakeMatch({
      id: 'A',
      home: 'AAA',
      away: 'BBB',
      date: '2026-10-01T06:00:00.000Z',
      sets: [1, 2, 3, 4],
    });
    const b = fakeMatch({
      id: 'B',
      home: 'CCC',
      away: 'AAA',
      date: '2026-10-02T06:00:00.000Z',
      sets: [1, 2, 3],
    });
    const s = teamSummary([orientMatch(b, 'away'), orientMatch(a, 'home')], {});
    const n = a.stats.teams.home.attack.n + b.stats.teams.away.attack.n;
    expect(s.box.attack.n).toBe(n);
    expect(s.sets).toBe(7);
    expect(s.trend.map((t) => t.matchId)).toEqual(['A', 'B']);
    const p1 = teamSummary([orientMatch(b, 'away'), orientMatch(a, 'home')], { rotations: [1] });
    expect(p1.rallies.every((r) => r.rotation.home === 1)).toBe(true);
    // 세트 필터: 출전 세트도 줄어든다
    expect(teamSummary([orientMatch(a, 'home')], { sets: [1, 2] }).sets).toBe(2);
  });

  it('리시버: 리시브가 있는 선수만, 시도 많은 순', () => {
    const r = receivers(teamSummary([orientMatch(doc, 'home')], {}));
    expect(r[0]!.box.reception.n).toBe(19); // 기준값: #14 Oh Eunyeol 19
    expect(r.every((x, i) => i === 0 || x.box.reception.n <= r[i - 1]!.box.reception.n)).toBe(true);
  });
});

describe('선수 (경기마다 등번호가 달라도)', () => {
  const m = orientMatch(doc, 'home');
  const g16 = golden.players.home.find((p: { shirtNumber: number }) => p.shirtNumber === 16);

  it('playerSummary = 기준값 선수 박스스코어', () => {
    const s = playerSummary([{ match: m, shirt: 16 }], 'HYUN26:LLM-90', {});
    expect(s.box.attack).toEqual(g16.attack);
    expect(s.box.points).toBe(19);
    expect(s.trend).toHaveLength(1);
  });

  it('focusPlayer 후 블로커 수별 = 기준값 attackByBlockers #16', () => {
    const R = focusPlayer(m.rallies, 16);
    const got = Object.fromEntries(
      attackByBlockerCount(R).map((l) => [l.key, { n: l.n, killPct: l.killPct }]),
    );
    expect(got).toEqual(golden.attackByBlockers.home['16']);
    expect(attackByBlockerCount(R, 16)).toEqual([]); // 원래 번호는 사라짐
  });

  it('세터(#20) 배분은 선수 필터로, 콤비·세터 콜·속공·서브 낙하', () => {
    const R = focusPlayer(m.rallies, 20);
    const sd = setterDistribution(R, { player: FOCUS }).home;
    expect(Object.values(sd.byContext.all!).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    const calls = setterCallUsage(R);
    expect(calls.reduce((a, c) => a + c.n, 0)).toBe(
      golden.players.home.find((p: { shirtNumber: number }) => p.shirtNumber === 20).set.n,
    );
    const R16 = focusPlayer(m.rallies, 16);
    expect(attackByCombination(R16).reduce((a, c) => a + c.n, 0)).toBe(g16.attack.n);
    expect(quickAttack(focusPlayer(m.rallies, 11)).n).toBeGreaterThan(0);
    const zones = serveLandingZones(R16);
    expect([...zones.values()].reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(g16.serve.n);
  });
});
