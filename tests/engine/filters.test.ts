import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildMatchDoc } from '../../src/engine/build';
import {
  availableRounds,
  filterRallies,
  hasRallyFilter,
  matchPassesFilters,
} from '../../src/engine/filters';
import { rallyPhase } from '../../src/engine/possessions';
import { sideoutBreak } from '../../src/engine/stats/sideout';
import { clutch } from '../../src/engine/stats/clutch';
import { skillBox, tally } from '../../src/engine/stats/box';

const doc = buildMatchDoc({
  source: readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8'),
  fileName: 'x.vsm',
  competitionId: 'c',
});
const golden = JSON.parse(readFileSync('tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json', 'utf8'));
const R = doc.rallies;

describe('filterRallies', () => {
  it('필터 없음 → 그대로', () => {
    expect(filterRallies(R, {}, 'home')).toHaveLength(176);
    expect(hasRallyFilter({})).toBe(false);
    expect(hasRallyFilter({ opponents: ['TJ'] })).toBe(false);
    expect(hasRallyFilter({ phase: 'sideout' })).toBe(true);
  });

  it('세트: 랠리 수 = 그 세트 점수 합', () => {
    const r = filterRallies(R, { sets: [1, 3] }, 'home');
    expect(r).toHaveLength(18 + 25 + 25 + 23);
    expect(new Set(r.map((x) => x.set))).toEqual(new Set([1, 3]));
  });

  it('로테이션은 분석 팀 기준: 로테이션별 시도 수가 기준값과 같다', () => {
    for (const side of ['home', 'away'] as const) {
      for (const rot of golden.sideoutBreak[side].rotations) {
        const r = filterRallies(R, { rotations: [rot.rotation] }, side);
        const sob = sideoutBreak(r)[side];
        expect(sob.sideout).toEqual(rot.sideout);
        expect(sob.break).toEqual(rot.break);
      }
    }
  });

  it('점수 상황 after20/deuce 는 기준값 클러치와 같고, 나머지 셋의 합이 normal', () => {
    for (const side of ['home', 'away'] as const) {
      const g = golden.clutch[side];
      expect(filterRallies(R, { scoreState: 'after20' }, side)).toHaveLength(g.after20.rallies);
      expect(filterRallies(R, { scoreState: 'deuce' }, side)).toHaveLength(g.deuce.rallies);
      const normal = (['leading', 'tied', 'trailing'] as const).reduce(
        (n, s) => n + filterRallies(R, { scoreState: s }, side).length,
        0,
      );
      expect(normal).toBe(g.normal.rallies);
      expect(clutch(filterRallies(R, { scoreState: 'after20' }, side))[side].after20).toEqual(
        g.after20,
      );
    }
  });

  it('리드·열세는 분석 팀 관점 (홈 리드 = 원정 열세)', () => {
    const homeLead = filterRallies(R, { scoreState: 'leading' }, 'home');
    const awayTrail = filterRallies(R, { scoreState: 'trailing' }, 'away');
    expect(homeLead).toEqual(awayTrail);
    expect(homeLead.every((r) => r.scoreBefore[0] > r.scoreBefore[1])).toBe(true);
  });

  it('여러 필터는 AND', () => {
    const r = filterRallies(R, { sets: [2], rotations: [1], scoreState: 'tied' }, 'home');
    expect(r.every((x) => x.set === 2 && x.rotation.home === 1)).toBe(true);
    expect(r.every((x) => x.scoreBefore[0] === x.scoreBefore[1])).toBe(true);
  });
});

describe('페이즈 (서브권 기준 랠리 필터)', () => {
  it('공격 지표는 기준값 phase 와 같다', () => {
    for (const side of ['home', 'away'] as const) {
      for (const phase of ['sideout', 'breakpoint'] as const) {
        const rs = filterRallies(R, { phase }, side);
        const box = skillBox(tally(rs.flatMap((r) => r.plays.filter((p) => p.team === side))), 0);
        const g = golden.phase[side][phase];
        expect({ n: box.attack.n, kill: box.attack.kill, killPct: box.attack.killPct }).toEqual({
          n: g.n,
          kill: g.kill,
          killPct: g.killPct,
        });
        expect(box.attack.eff).toBe(g.eff);
      }
    }
  });

  it('사이드아웃 = 상대 서브, 브레이크 포인트 = 우리 서브', () => {
    const so = filterRallies(R, { phase: 'sideout' }, 'home');
    const bp = filterRallies(R, { phase: 'breakpoint' }, 'home');
    expect(so.every((r) => r.serveTeam === 'away')).toBe(true);
    expect(bp.every((r) => r.serveTeam === 'home')).toBe(true);
    expect(so.length + bp.length).toBe(R.filter((r) => r.serveTeam).length);
    // 상대 기준으로는 뒤바뀐다
    expect(filterRallies(R, { phase: 'breakpoint' }, 'away')).toHaveLength(so.length);
    expect(hasRallyFilter({ phase: 'breakpoint' })).toBe(true);
  });

  it('rallyPhase', () => {
    const r = R.find((x) => x.serveTeam === 'home')!;
    expect(rallyPhase(r, 'home')).toBe('breakpoint');
    expect(rallyPhase(r, 'away')).toBe('sideout');
    expect(rallyPhase({ ...r, serveTeam: null }, 'home')).toBeNull();
  });
});

describe('matchPassesFilters', () => {
  const m = { date: '2026-10-09T06:30:00.000Z', home: 'HYUN26', away: 'TJ' };

  it('라운드: 라운드가 없는 경기는 라운드를 고르면 빠진다', () => {
    expect(matchPassesFilters({ ...m, round: 2 }, { rounds: [1, 2] })).toBe(true);
    expect(matchPassesFilters({ ...m, round: 3 }, { rounds: [1, 2] })).toBe(false);
    expect(matchPassesFilters({ ...m, round: null }, { rounds: [1] })).toBe(false);
    expect(matchPassesFilters({ ...m, round: 'PO' }, { rounds: ['PO'] })).toBe(true);
    expect(matchPassesFilters({ ...m, round: 'SPO' }, { rounds: ['PO'] })).toBe(false);
    expect(matchPassesFilters(m, {})).toBe(true);
    expect(
      availableRounds([{ round: 2 }, { round: null }, {}, { round: 1 }, { round: 2 }]),
    ).toEqual([1, 2]);
    expect(
      availableRounds([{ round: 'CH' }, { round: 6 }, { round: 'SPO' }, { round: 1 }]),
    ).toEqual([1, 6, 'SPO', 'CH']);
  });

  it('상대팀: 팀 기준이면 맞상대, 아니면 두 팀 중 하나', () => {
    expect(matchPassesFilters(m, { opponents: ['TJ'] }, 'HYUN26')).toBe(true);
    expect(matchPassesFilters(m, { opponents: ['HYUN26'] }, 'HYUN26')).toBe(false);
    expect(matchPassesFilters(m, { opponents: ['TJ'] }, 'KB26')).toBe(false);
    expect(matchPassesFilters(m, { opponents: ['HYUN26'] })).toBe(true);
    expect(matchPassesFilters(m, { opponents: ['KB26'] })).toBe(false);
  });

  it('기간: KST 날짜, 양 끝 포함', () => {
    expect(matchPassesFilters(m, { dateRange: ['2026-10-09', '2026-10-09'] })).toBe(true);
    expect(matchPassesFilters(m, { dateRange: ['2026-10-10', '2026-10-31'] })).toBe(false);
    // UTC 10/9 15:30 = KST 10/10 00:30
    const late = { ...m, date: '2026-10-09T15:30:00.000Z' };
    expect(matchPassesFilters(late, { dateRange: ['2026-10-10', '2026-10-10'] })).toBe(true);
    expect(matchPassesFilters(m, { dateRange: ['', '2026-10-08'] })).toBe(false);
  });
});
