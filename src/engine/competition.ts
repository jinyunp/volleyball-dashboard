// 대회 단위 집계 (docs/05 §12). 입력은 CompetitionDoc.matches 뿐 (랠리 없음).
// 팀 랭킹·리더보드는 경기별 % 의 평균이 아니라 대회 전체 시도 수로 다시 합산한다.
import { COUNT_INCOMPLETE_IN_RECORD, matchPoints } from '../config/standings';
import { matchResult } from './build';
import { matchPassesFilters } from './filters';
import { SIDES } from './normalize';
import { pct, r1 } from './round';
import { matchSummary } from './stats/pointSources';
import type {
  CompetitionDoc,
  Filters,
  MatchSummaryVisual,
  PlayerMeta,
  Position,
  Ratio,
  Side,
  SkillBox,
} from './types';

export type CompetitionMatch = CompetitionDoc['matches'][number];
/** 팀 코드 → 대표 코드 (팀 별칭). 없으면 그대로 */
export type Canonical = (code: string) => string;
const identity: Canonical = (c) => c;

/** 상대팀·기간 필터 (순위표에는 쓰지 않는다, docs/06 §5) */
export function filterCompetitionMatches(
  matches: CompetitionMatch[],
  f: Filters,
): CompetitionMatch[] {
  return matches.filter((m) => matchPassesFilters(m, f));
}

/* ------------------------------------------------------------------ 박스스코어 합산 */

/** 여러 박스스코어의 횟수를 더하고 비율을 다시 계산한다 (setsPlayed 를 주면 세트당 블로킹) */
export function sumBoxes(boxes: SkillBox[], setsPlayed?: number): SkillBox {
  const s = (f: (b: SkillBox) => number) => boxes.reduce((a, b) => a + f(b), 0);
  const serve = { n: s((b) => b.serve.n), ace: s((b) => b.serve.ace), err: s((b) => b.serve.err) };
  const rec = {
    n: s((b) => b.reception.n),
    perfect: s((b) => b.reception.perfect),
    positive: s((b) => b.reception.positive),
    err: s((b) => b.reception.err),
  };
  const att = {
    n: s((b) => b.attack.n),
    kill: s((b) => b.attack.kill),
    err: s((b) => b.attack.err),
    blocked: s((b) => b.attack.blocked),
  };
  const dig = { n: s((b) => b.dig.n), success: s((b) => b.dig.success) };
  const block = {
    n: s((b) => b.block.n),
    point: s((b) => b.block.point),
    positive: s((b) => b.block.positive),
    err: s((b) => b.block.err),
  };
  const box: SkillBox = {
    serve: {
      ...serve,
      acePct: pct(serve.ace, serve.n),
      errPct: pct(serve.err, serve.n),
      eff: pct(serve.ace - serve.err, serve.n),
    },
    reception: {
      ...rec,
      perfectPct: pct(rec.perfect, rec.n),
      positivePct: pct(rec.positive, rec.n),
      eff: pct(rec.positive - rec.err, rec.n),
    },
    attack: {
      ...att,
      killPct: pct(att.kill, att.n),
      eff: pct(att.kill - att.err - att.blocked, att.n),
    },
    block,
    dig: { ...dig, successPct: pct(dig.success, dig.n) },
    set: { n: s((b) => b.set.n), assist: s((b) => b.set.assist) },
    points: s((b) => b.points),
  };
  if (setsPlayed) box.block.perSet = r1(box.block.point / setsPlayed);
  return box;
}

const sumRatio = (rs: Ratio[]): Ratio => {
  const won = rs.reduce((a, r) => a + r.won, 0);
  const n = rs.reduce((a, r) => a + r.n, 0);
  return { won, n, pct: pct(won, n) };
};

/* ------------------------------------------------------------------ 팀 집계 */

export interface TeamAggregate {
  code: string;
  matches: number;
  sets: number;
  box: SkillBox;
  sideout: Ratio;
  break: Ratio;
}

export function aggregateTeams(
  matches: CompetitionMatch[],
  canonical: Canonical = identity,
): TeamAggregate[] {
  const acc = new Map<
    string,
    { m: number; sets: number; boxes: SkillBox[]; so: Ratio[]; bp: Ratio[] }
  >();
  for (const m of matches) {
    for (const s of SIDES) {
      const code = canonical(m[s]);
      const t = m.stats.teams[s];
      let a = acc.get(code);
      if (!a) acc.set(code, (a = { m: 0, sets: 0, boxes: [], so: [], bp: [] }));
      a.m++;
      a.sets += t.setsPlayed;
      a.boxes.push(t);
      a.so.push(t.sideout);
      a.bp.push(t.break);
    }
  }
  return [...acc].map(([code, a]) => ({
    code,
    matches: a.m,
    sets: a.sets,
    box: sumBoxes(a.boxes, a.sets),
    sideout: sumRatio(a.so),
    break: sumRatio(a.bp),
  }));
}

/** 팀 랭킹 지표 (docs/01 T-3) */
export const TEAM_METRICS = [
  'attackEff',
  'receptionPositivePct',
  'blockPerSet',
  'serveAcePct',
  'serveErrPct',
  'sideoutPct',
  'breakPct',
] as const;
export type TeamMetric = (typeof TEAM_METRICS)[number];

export interface MetricValue {
  value: number | null;
  /** 분자·분모 (호버 문구: 값 + 시도 수) */
  num: number;
  den: number;
  /** 낮을수록 좋은 지표 (서브 범실률) */
  lowerIsBetter: boolean;
}

export function teamMetric(t: TeamAggregate, m: TeamMetric): MetricValue {
  const b = t.box;
  switch (m) {
    case 'attackEff':
      return {
        value: b.attack.eff,
        num: b.attack.kill - b.attack.err - b.attack.blocked,
        den: b.attack.n,
        lowerIsBetter: false,
      };
    case 'receptionPositivePct':
      return {
        value: b.reception.positivePct,
        num: b.reception.positive,
        den: b.reception.n,
        lowerIsBetter: false,
      };
    case 'blockPerSet':
      return {
        value: b.block.perSet ?? null,
        num: b.block.point,
        den: t.sets,
        lowerIsBetter: false,
      };
    case 'serveAcePct':
      return { value: b.serve.acePct, num: b.serve.ace, den: b.serve.n, lowerIsBetter: false };
    case 'serveErrPct':
      return { value: b.serve.errPct, num: b.serve.err, den: b.serve.n, lowerIsBetter: true };
    case 'sideoutPct':
      return { value: t.sideout.pct, num: t.sideout.won, den: t.sideout.n, lowerIsBetter: false };
    case 'breakPct':
      return { value: t.break.pct, num: t.break.won, den: t.break.n, lowerIsBetter: false };
  }
}

/** 지표 순위: 좋은 쪽이 먼저, 값 없음은 맨 뒤, 같으면 팀 코드 순 */
export function rankTeams(teams: TeamAggregate[], m: TeamMetric) {
  return teams
    .map((t) => ({ team: t, metric: teamMetric(t, m) }))
    .sort((a, b) => {
      const x = a.metric.value;
      const y = b.metric.value;
      if (x === null || y === null)
        return x === y ? a.team.code.localeCompare(b.team.code) : x === null ? 1 : -1;
      const d = a.metric.lowerIsBetter ? x - y : y - x;
      return d || a.team.code.localeCompare(b.team.code);
    });
}

/* ------------------------------------------------------------------ 순위표 */

export interface StandingRow {
  rank: number;
  code: string;
  /** 승패가 정해진 경기 수 (= 승 + 패) */
  played: number;
  won: number;
  lost: number;
  /** 승패 미확정 경기 수 (승패·승점 제외, 세트·점수 득실에는 포함) */
  incomplete: number;
  points: number;
  setsWon: number;
  setsLost: number;
  /** 딴 세트 ÷ 잃은 세트 (소수 3자리). 잃은 세트 0 이면 null */
  setRatio: number | null;
  pointsFor: number;
  pointsAgainst: number;
  pointRatio: number | null;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const ratio = (a: number, b: number) => (b ? r3(a / b) : null);
/** 정렬용: 분모 0 이면 분자가 있을 때 무한대 */
const sortRatio = (v: number | null, num: number) => (v !== null ? v : num > 0 ? Infinity : 0);

export function standings(
  matches: CompetitionMatch[],
  canonical: Canonical = identity,
): StandingRow[] {
  const acc = new Map<string, Omit<StandingRow, 'rank' | 'setRatio' | 'pointRatio'>>();
  const row = (code: string) => {
    let r = acc.get(code);
    if (!r) {
      r = {
        code,
        played: 0,
        won: 0,
        lost: 0,
        incomplete: 0,
        points: 0,
        setsWon: 0,
        setsLost: 0,
        pointsFor: 0,
        pointsAgainst: 0,
      };
      acc.set(code, r);
    }
    return r;
  };
  for (const m of matches) {
    const { setsWon, result } = matchResult(m.setScores);
    const sides = { home: row(canonical(m.home)), away: row(canonical(m.away)) };
    for (const s of SIDES) {
      const r = sides[s];
      const i = s === 'home' ? 0 : 1;
      r.setsWon += setsWon[i]!;
      r.setsLost += setsWon[1 - i]!;
      for (const sc of m.setScores) {
        r.pointsFor += sc[i]!;
        r.pointsAgainst += sc[1 - i]!;
      }
    }
    const decided = result !== 'incomplete';
    if (!decided && !COUNT_INCOMPLETE_IN_RECORD) {
      sides.home.incomplete++;
      sides.away.incomplete++;
      continue;
    }
    // COUNT_INCOMPLETE_IN_RECORD 이면 세트를 더 딴 쪽을 승자로 (동률은 승패 없음)
    const winner: Side | null =
      result === 'home' || result === 'away'
        ? result
        : setsWon[0] > setsWon[1]
          ? 'home'
          : setsWon[1] > setsWon[0]
            ? 'away'
            : null;
    if (!winner) continue;
    const loser: Side = winner === 'home' ? 'away' : 'home';
    const w = winner === 'home' ? 0 : 1;
    const [wp, lp] = matchPoints(setsWon[w]!, setsWon[1 - w]!);
    sides[winner].played++;
    sides[winner].won++;
    sides[winner].points += wp;
    sides[loser].played++;
    sides[loser].lost++;
    sides[loser].points += lp;
  }
  const rows = [...acc.values()].map((r) => ({
    ...r,
    setRatio: ratio(r.setsWon, r.setsLost),
    pointRatio: ratio(r.pointsFor, r.pointsAgainst),
  }));
  // 승점 → 승 → 세트득실률 → 점수득실률 (docs/05 §12), 같으면 팀 코드
  rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.won - a.won ||
      sortRatio(b.setRatio, b.setsWon) - sortRatio(a.setRatio, a.setsWon) ||
      sortRatio(b.pointRatio, b.pointsFor) - sortRatio(a.pointRatio, a.pointsFor) ||
      a.code.localeCompare(b.code),
  );
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

/** 승패 미확정 경기 수 (순위표 아래 안내) */
export const incompleteCount = (matches: CompetitionMatch[]): number =>
  matches.filter((m) => m.result === 'incomplete').length;

/* ------------------------------------------------------------------ 선수 리더보드 */

export interface PlayerAggregate {
  playerId: string;
  team: string;
  shirtNumber: number;
  matches: number;
  sets: number;
  box: SkillBox;
}

export function aggregatePlayers(
  matches: CompetitionMatch[],
  canonical: Canonical = identity,
): PlayerAggregate[] {
  const acc = new Map<
    string,
    { team: string; no: number; m: number; sets: number; boxes: SkillBox[] }
  >();
  for (const m of matches) {
    for (const s of SIDES) {
      for (const p of m.stats.players[s]) {
        let a = acc.get(p.playerId);
        if (!a)
          acc.set(
            p.playerId,
            (a = { team: canonical(m[s]), no: p.shirtNumber, m: 0, sets: 0, boxes: [] }),
          );
        a.no = p.shirtNumber; // 최근 경기 등번호
        a.m++;
        a.sets += p.setsPlayed;
        a.boxes.push(p);
      }
    }
  }
  return [...acc].map(([playerId, a]) => ({
    playerId,
    team: a.team,
    shirtNumber: a.no,
    matches: a.m,
    sets: a.sets,
    box: sumBoxes(a.boxes),
  }));
}

/** 리더보드 지표 (docs/01 T-4). minDefault = 기본 최소 시도 (docs/05 §12). 득점의 "시도" 는 출전 세트 */
export const PLAYER_METRICS = {
  points: {
    get: (b: SkillBox) => b.points,
    attempts: (p: PlayerAggregate) => p.sets,
    pct: false,
    minDefault: 0,
  },
  attackKillPct: {
    get: (b: SkillBox) => b.attack.killPct,
    attempts: (p: PlayerAggregate) => p.box.attack.n,
    pct: true,
    minDefault: 20,
  },
  attackEff: {
    get: (b: SkillBox) => b.attack.eff,
    attempts: (p: PlayerAggregate) => p.box.attack.n,
    pct: true,
    minDefault: 20,
  },
  aces: {
    get: (b: SkillBox) => b.serve.ace,
    attempts: (p: PlayerAggregate) => p.box.serve.n,
    pct: false,
    minDefault: 0,
  },
  blocks: {
    get: (b: SkillBox) => b.block.point,
    attempts: (p: PlayerAggregate) => p.box.block.n,
    pct: false,
    minDefault: 0,
  },
  receptionEff: {
    get: (b: SkillBox) => b.reception.eff,
    attempts: (p: PlayerAggregate) => p.box.reception.n,
    pct: true,
    minDefault: 20,
  },
} as const;
export type PlayerMetric = keyof typeof PLAYER_METRICS;

export interface LeaderRow {
  rank: number;
  player: PlayerAggregate;
  value: number;
  attempts: number;
}

/**
 * 지표 순으로 정렬. 최소 시도 미만·값 없음은 뺀다. position 을 주면 그 포지션(추정)만.
 * 같은 값은 같은 순위 (1, 2, 2, 4), 같으면 시도 많은 순 → ID 순으로 나열
 */
export function leaderboard(
  players: PlayerAggregate[],
  metric: PlayerMetric,
  opts: {
    minAttempts?: number;
    position?: Position;
    positionOf?: (playerId: string) => Position;
  } = {},
): LeaderRow[] {
  const def = PLAYER_METRICS[metric];
  const min = opts.minAttempts ?? def.minDefault;
  const rows = players
    .filter((p) => !opts.position || opts.positionOf?.(p.playerId) === opts.position)
    .map((p) => ({ player: p, value: def.get(p.box), attempts: def.attempts(p) }))
    .filter(
      (r): r is { player: PlayerAggregate; value: number; attempts: number } =>
        r.value !== null && r.attempts >= min && (def.pct || r.value > 0),
    )
    .sort(
      (a, b) =>
        b.value - a.value ||
        b.attempts - a.attempts ||
        a.player.playerId.localeCompare(b.player.playerId),
    );
  let rank = 0;
  return rows.map((r, i) => {
    if (i === 0 || r.value !== rows[i - 1]!.value) rank = i + 1;
    return { ...r, rank };
  });
}

/* ------------------------------------------------------------------ 경기요약 visual (T-1) */

/** CompetitionDoc 의 경기 통계만으로 경기요약 visual (MatchDoc 없이) */
export function competitionMatchSummary(m: CompetitionMatch): Record<Side, MatchSummaryVisual> {
  return matchSummary(
    { home: m.stats.teams.home.pointSources, away: m.stats.teams.away.pointSources },
    m.stats.teams,
  );
}

/** index.json 팀 명단 → 선수 ID 로 명단 정보 찾기 */
export function playerLookup(
  teams: { players: PlayerMeta[] }[],
): (id: string) => PlayerMeta | undefined {
  const map = new Map<string, PlayerMeta>();
  for (const t of teams) for (const p of t.players) map.set(p.id, p);
  return (id) => map.get(id);
}

/** 대회 전체 사이드아웃%·브레이크% (산점도 기준선). 모든 팀 시도 합산 */
export function competitionAverages(teams: TeamAggregate[]): { sideout: Ratio; break: Ratio } {
  return {
    sideout: sumRatio(teams.map((t) => t.sideout)),
    break: sumRatio(teams.map((t) => t.break)),
  };
}

/** 대회 전체 합산 (팀·선수 화면 KPI 의 "대회 평균 대비"). 모든 팀 시도 합산 */
export function competitionTotals(matches: CompetitionMatch[]): {
  box: SkillBox;
  sideout: Ratio;
  break: Ratio;
} {
  const teams = aggregateTeams(matches);
  return { box: sumBoxes(teams.map((t) => t.box)), ...competitionAverages(teams) };
}
