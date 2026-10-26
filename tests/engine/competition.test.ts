// 대회 집계 (docs/05 §12): 합산 방식, 정렬, 승점, 미확정 경기 처리. 가짜 경기 3개로 검증.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matchPoints } from '../../src/config/standings';
import {
  aggregatePlayers,
  aggregateTeams,
  competitionMatchSummary,
  filterCompetitionMatches,
  incompleteCount,
  leaderboard,
  rankTeams,
  standings,
  sumBoxes,
  teamMetric,
} from '../../src/engine/competition';
import { pct } from '../../src/engine/round';
import { buildCompetitionDoc } from '../../src/engine/build';
import { fakeCompetition, fakeMatch } from './helpers/fakeMatches';

const { docs, competition } = fakeCompetition();
const M = competition.matches;
const [m1, m2, m3] = docs as [(typeof docs)[0], (typeof docs)[0], (typeof docs)[0]];

describe('가짜 경기 헬퍼', () => {
  it('결과가 의도대로', () => {
    expect(docs.map((d) => [d.meta.result, d.meta.setsWon])).toEqual([
      ['incomplete', [2, 2]],
      ['home', [3, 0]],
      ['home', [3, 2]],
    ]);
  });
});

describe('승점 규칙 (src/config/standings.ts)', () => {
  it('3:0·3:1 승 3점, 3:2 승 2점 / 2:3 패 1점', () => {
    expect(matchPoints(3, 0)).toEqual([3, 0]);
    expect(matchPoints(3, 1)).toEqual([3, 0]);
    expect(matchPoints(3, 2)).toEqual([2, 1]);
  });
});

describe('순위표', () => {
  const rows = standings(M);
  const by = (code: string) => rows.find((r) => r.code === code)!;

  it('승점 순: BBB(3점) > CCC(2점) > AAA(1점)', () => {
    expect(rows.map((r) => [r.rank, r.code, r.won, r.lost, r.points])).toEqual([
      [1, 'BBB', 1, 0, 3],
      [2, 'CCC', 1, 1, 2],
      [3, 'AAA', 0, 1, 1],
    ]);
  });

  it('승점이 승보다 먼저: YYY(1승 5점) > XXX(2승 4점)', () => {
    const w32: [number, number][] = [
      [25, 20],
      [20, 25],
      [25, 20],
      [20, 25],
      [15, 10],
    ];
    const w30: [number, number][] = [
      [25, 20],
      [25, 20],
      [25, 20],
    ];
    const g = (id: string, home: string, away: string, setScores: [number, number][]) => ({
      ...M[1]!,
      matchId: id,
      home,
      away,
      setScores,
    });
    const rows2 = standings([
      g('a', 'XXX', 'YYY', w32),
      g('b', 'XXX', 'YYY', w32),
      g('c', 'YYY', 'ZZZ', w30),
    ]);
    expect(rows2.map((r) => [r.code, r.won, r.points])).toEqual([
      ['YYY', 1, 5],
      ['XXX', 2, 4],
      ['ZZZ', 0, 0],
    ]);
  });

  it('미확정 경기는 승패·승점에서 빼고, 세트·점수 득실에는 넣는다', () => {
    expect(by('AAA')).toMatchObject({ played: 1, incomplete: 1, setsWon: 4, setsLost: 5 });
    expect(by('BBB')).toMatchObject({ played: 1, incomplete: 1, setsWon: 5, setsLost: 2 });
    expect(by('BBB').setRatio).toBe(2.5);
    expect(by('AAA').setRatio).toBe(0.8);
    // AAA 점수: M1 홈 87 + M3 원정 (25+16+23+25+16)
    expect(by('AAA').pointsFor).toBe(87 + 105);
    expect(incompleteCount(M)).toBe(1);
  });

  it('승·승점이 같으면 세트득실률', () => {
    // M1 을 빼면 BBB·CCC 모두 1승이지만 승점 3 vs 2. M2 만 남기면 BBB 단독 1위
    const only = standings(M.filter((m) => m.matchId !== 'M1'));
    expect(only[0]!.code).toBe('BBB');
    const tie = standings([M[1]!, { ...M[1]!, matchId: 'X', home: 'CCC', away: 'BBB' }]);
    // 1승 1패 3점 동률 → 세트득실률 3/3 = 1 동률 → 점수득실률 동률 → 코드 순
    expect(tie.map((r) => r.code)).toEqual(['BBB', 'CCC']);
  });

  it('별칭: 대표 코드로 묶는다', () => {
    const rows2 = standings(M, (c) => (c === 'CCC' ? 'AAA' : c));
    expect(rows2.map((r) => r.code).sort()).toEqual(['AAA', 'BBB']);
  });
});

describe('팀 랭킹: 시도 합산 (경기별 % 의 평균이 아님)', () => {
  const teams = aggregateTeams(M);
  const aaa = teams.find((t) => t.code === 'AAA')!;
  // AAA = M1 홈 + M3 원정
  const parts = [m1.stats.teams.home, m3.stats.teams.away];

  it('공격 성공률·효율 = 합친 득점 ÷ 합친 시도', () => {
    const kill = parts[0]!.attack.kill + parts[1]!.attack.kill;
    const n = parts[0]!.attack.n + parts[1]!.attack.n;
    expect(aaa.box.attack.n).toBe(n);
    expect(aaa.box.attack.killPct).toBe(pct(kill, n));
    const avg = (parts[0]!.attack.killPct! + parts[1]!.attack.killPct!) / 2;
    expect(aaa.box.attack.killPct).not.toBe(Math.round(avg * 10) / 10);
  });

  it('사이드아웃·브레이크도 합산, 세트당 블로킹 = 블로킹 ÷ 출전 세트', () => {
    const won = parts[0]!.sideout.won + parts[1]!.sideout.won;
    const n = parts[0]!.sideout.n + parts[1]!.sideout.n;
    expect(aaa.sideout).toEqual({ won, n, pct: pct(won, n) });
    expect(aaa.sets).toBe(4 + 5);
    expect(aaa.box.block.perSet).toBe(
      Math.round(((parts[0]!.block.point + parts[1]!.block.point) / 9) * 10) / 10,
    );
    expect(teamMetric(aaa, 'blockPerSet')).toMatchObject({ den: 9 });
  });

  it('sumBoxes 하나면 원래 박스와 같다', () => {
    const t = m1.stats.teams.home;
    const one = sumBoxes([t], t.setsPlayed);
    expect(one.attack).toEqual(t.attack);
    expect(one.reception).toEqual(t.reception);
    expect(one.serve).toEqual(t.serve);
    expect(one.dig).toEqual(t.dig);
    expect(one.block).toEqual(t.block);
  });

  it('정렬: 높은 순, 서브 범실률은 낮은 순', () => {
    const killOrder = rankTeams(teams, 'attackEff').map((r) => r.metric.value!);
    expect(killOrder).toEqual([...killOrder].sort((a, b) => b - a));
    const errOrder = rankTeams(teams, 'serveErrPct').map((r) => r.metric.value!);
    expect(errOrder).toEqual([...errOrder].sort((a, b) => a - b));
  });
});

describe('선수 리더보드', () => {
  const players = aggregatePlayers(M);

  it('선수 ID 로 경기 합산 (BBB 홈 선수 = M2 + 세트가 다른 M4)', () => {
    // 가짜 경기는 홈 = 원본 홈 명단이므로, BBB 가 다시 홈인 경기를 하나 더 만든다
    const m4 = fakeMatch({
      id: 'M4',
      home: 'BBB',
      away: 'AAA',
      date: '2026-10-04T06:00:00.000Z',
      sets: [1, 2, 3],
    });
    const all = [...M, ...buildCompetitionDoc({ id: 'c', name: 'c' }, [m4]).matches];
    const a = m2.stats.players.home[0]!;
    const b = m4.stats.players.home.find((x) => x.playerId === a.playerId)!;
    const p = aggregatePlayers(all).find((x) => x.playerId === a.playerId)!;
    expect(p.matches).toBe(2);
    expect(p.box.points).toBe(a.points + b.points);
    expect(p.box.attack.killPct).toBe(pct(a.attack.kill + b.attack.kill, a.attack.n + b.attack.n));
  });

  it('최소 시도 필터와 정렬 (공격 성공률, 기본 최소 20)', () => {
    const rows = leaderboard(players, 'attackKillPct');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.attempts >= 20)).toBe(true);
    expect(rows.map((r) => r.value)).toEqual([...rows.map((r) => r.value)].sort((a, b) => b - a));
    expect(leaderboard(players, 'attackKillPct', { minAttempts: 0 }).length).toBeGreaterThan(
      rows.length,
    );
  });

  it('같은 값은 같은 순위, 개수 지표는 0 제외', () => {
    const rows = leaderboard(players, 'aces');
    expect(rows.every((r) => r.value > 0)).toBe(true);
    for (let i = 1; i < rows.length; i++) {
      if (rows[i]!.value === rows[i - 1]!.value) expect(rows[i]!.rank).toBe(rows[i - 1]!.rank);
    }
  });

  it('포지션 필터', () => {
    const rows = leaderboard(players, 'points', {
      position: 'L',
      positionOf: (id) => (id.endsWith('OER-97') ? 'L' : 'OH'),
    });
    expect(rows.every((r) => r.player.playerId.endsWith('OER-97'))).toBe(true);
  });
});

describe('경기요약 visual (CompetitionDoc 만으로)', () => {
  it('MatchDoc 의 summary 와 같다 = 기준값 matchSummary', () => {
    const golden = JSON.parse(
      readFileSync('tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json', 'utf8'),
    );
    expect(competitionMatchSummary(M[0]!)).toEqual(m1.meta.summary);
    expect(competitionMatchSummary(M[0]!)).toEqual(golden.matchSummary);
  });
});

describe('상대팀·기간 필터', () => {
  it('상대팀: 두 팀 중 하나라도', () => {
    expect(filterCompetitionMatches(M, { opponents: ['CCC'] }).map((m) => m.matchId)).toEqual([
      'M2',
      'M3',
    ]);
  });
  it('기간: KST 날짜', () => {
    expect(
      filterCompetitionMatches(M, { dateRange: ['2026-10-02', ''] }).map((m) => m.matchId),
    ).toEqual(['M2', 'M3']);
  });
});
