// 팀·선수 단위 (여러 경기 누적, docs/05 §13). 순수 함수.
// 경기마다 분석 팀을 home 으로 돌려 놓으면(orient) 경기 단위 함수를 그대로 여러 경기에 쓸 수 있다.
import { sumBoxes } from './competition';
import { filterRallies } from './filters';
import { pct } from './round';
import { sideoutBreak, type SideoutBreak } from './stats/sideout';
import { playerBoxes, teamBoxes } from './stats/computeStats';
import type {
  Filters,
  MatchDoc,
  MatchEvent,
  Play,
  PlayerMeta,
  Rally,
  Ratio,
  Side,
  SkillBox,
  SetDoc,
  TeamRef,
} from './types';

const flip = (s: Side): Side => (s === 'home' ? 'away' : 'home');
const swap = <T>(x: [T, T]): [T, T] => [x[1], x[0]];

/** side 팀이 home 이 되도록 랠리를 뒤집는다 (side = home 이면 그대로) */
export function orientRallies(rallies: Rally[], side: Side): Rally[] {
  if (side === 'home') return rallies;
  return rallies.map((r) => ({
    ...r,
    serveTeam: r.serveTeam && flip(r.serveTeam),
    winner: flip(r.winner),
    scoreBefore: swap(r.scoreBefore),
    scoreAfter: swap(r.scoreAfter),
    rotation: { home: r.rotation.away, away: r.rotation.home },
    lineup: { home: r.lineup.away, away: r.lineup.home },
    plays: r.plays.map((p) => ({ ...p, team: flip(p.team) })),
  }));
}

export function orientEvents(events: MatchEvent[], side: Side): MatchEvent[] {
  if (side === 'home') return events;
  return events.map((e) => ({ ...e, team: flip(e.team), score: swap(e.score) }));
}

/** 분석 팀(home 으로 돌린) 관점의 경기 */
export interface OrientedMatch {
  matchId: string;
  date: string;
  /** 원래 경기에서 분석 팀의 위치 */
  side: Side;
  team: TeamRef;
  opponent: TeamRef;
  setsPlayed: number;
  /** 분석 팀 기준 경기 승패 (미확정 경기는 null)와 세트 승수 */
  won: boolean | null;
  setsWon: [number, number];
  /** 세트별 선발 (분석 팀 = home) */
  sets: SetDoc[];
  rallies: Rally[];
  rosters: { home: PlayerMeta[]; away: PlayerMeta[] };
}

export function orientMatch(doc: MatchDoc, side: Side): OrientedMatch {
  const opp = flip(side);
  return {
    matchId: doc.meta.id,
    date: doc.meta.date,
    side,
    team: doc.meta[side],
    opponent: doc.meta[opp],
    setsPlayed: doc.sets.length,
    won: doc.meta.result === 'incomplete' ? null : doc.meta.result === side,
    setsWon: side === 'home' ? doc.meta.setsWon : swap(doc.meta.setsWon),
    sets:
      side === 'home'
        ? doc.sets
        : doc.sets.map((s) => ({
            ...s,
            score: swap(s.score),
            startingRotation: { home: s.startingRotation.away, away: s.startingRotation.home },
            startingLineup: { home: s.startingLineup.away, away: s.startingLineup.home },
          })),
    rallies: orientRallies(doc.rallies, side),
    rosters: { home: doc.rosters[side], away: doc.rosters[opp] },
  };
}

/** 경기에 필터 적용 (분석 팀 = home 기준). 세트 필터가 있으면 출전 세트도 그만큼 */
function filtered(m: OrientedMatch, f: Filters): { rallies: Rally[]; sets: number } {
  const rallies = filterRallies(m.rallies, f, 'home');
  const sets = f.sets?.length ? m.sets.filter((s) => f.sets!.includes(s.set)).length : m.setsPlayed;
  return { rallies, sets };
}

const statsInput = (m: OrientedMatch, rallies: Rally[], sets: number) => ({
  rallies,
  setsPlayed: sets,
  teamCodes: { home: m.team.code, away: m.opponent.code },
  rosters: m.rosters,
});

/* ------------------------------------------------------------------ 팀 */

export interface TeamTrendPoint {
  matchId: string;
  date: string;
  opponent: TeamRef;
  attackEff: number | null;
  attackN: number;
  receptionPositivePct: number | null;
  receptionN: number;
  sideout: Ratio;
}

export interface TeamSummary {
  matches: number;
  sets: number;
  /** 필터 적용한 모든 랠리 (분석 팀 = home) */
  rallies: Rally[];
  box: SkillBox;
  sideout: Ratio;
  break: Ratio;
  /** 로테이션별 사이드아웃·브레이크 (G-4 페이즈 비교), 1~6 순서 */
  rotations: SideoutBreak['rotations'];
  trend: TeamTrendPoint[];
  /** 선수별 합산 (경기마다 등번호 → 선수 ID) */
  players: { playerId: string; shirtNumber: number; box: SkillBox }[];
}

export function teamSummary(matches: OrientedMatch[], f: Filters): TeamSummary {
  const sorted = [...matches].sort((a, b) => a.date.localeCompare(b.date));
  const all: Rally[] = [];
  const boxes: SkillBox[] = [];
  const trend: TeamTrendPoint[] = [];
  const players = new Map<string, { shirtNumber: number; boxes: SkillBox[] }>();
  let sets = 0;

  for (const m of sorted) {
    const { rallies, sets: s } = filtered(m, f);
    all.push(...rallies);
    sets += s;
    const box = teamBoxes(rallies, s).home;
    boxes.push(box);
    trend.push({
      matchId: m.matchId,
      date: m.date,
      opponent: m.opponent,
      attackEff: box.attack.eff,
      attackN: box.attack.n,
      receptionPositivePct: box.reception.positivePct,
      receptionN: box.reception.n,
      sideout: sideoutBreak(rallies).home.sideout,
    });
    for (const p of playerBoxes(statsInput(m, rallies, s)).home) {
      let a = players.get(p.playerId);
      if (!a) players.set(p.playerId, (a = { shirtNumber: p.shirtNumber, boxes: [] }));
      a.shirtNumber = p.shirtNumber;
      a.boxes.push(p);
    }
  }

  const sob = sideoutBreak(all).home;
  return {
    matches: sorted.length,
    sets,
    rallies: all,
    box: sumBoxes(boxes, sets),
    sideout: sob.sideout,
    break: sob.break,
    rotations: sob.rotations,
    trend,
    players: [...players].map(([playerId, a]) => ({
      playerId,
      shirtNumber: a.shirtNumber,
      box: sumBoxes(a.boxes),
    })),
  };
}

export interface RecentForm {
  won: number;
  lost: number;
  /** 날짜순 (마지막이 가장 최근). diff = 딴 세트 − 잃은 세트, won = null 이면 승패 미확정 */
  matches: (Pick<OrientedMatch, 'matchId' | 'date' | 'opponent' | 'won' | 'setsWon'> & {
    diff: number;
  })[];
}

/** 최근 n 경기 승/패 (G-12) */
export function recentForm(matches: OrientedMatch[], n: number): RecentForm {
  const last = [...matches].sort((a, b) => a.date.localeCompare(b.date)).slice(-n);
  return {
    won: last.filter((m) => m.won === true).length,
    lost: last.filter((m) => m.won === false).length,
    matches: last.map(({ matchId, date, opponent, won, setsWon }) => ({
      matchId,
      date,
      opponent,
      won,
      setsWon,
      diff: setsWon[0] - setsWon[1],
    })),
  };
}

/** 리시버별 리시브 (G-5): 리시브가 있는 선수, 시도 많은 순 */
export function receivers(summary: TeamSummary) {
  return summary.players
    .filter((p) => p.box.reception.n > 0)
    .sort((a, b) => b.box.reception.n - a.box.reception.n || a.shirtNumber - b.shirtNumber);
}

/* ------------------------------------------------------------------ 선수 */

/**
 * 선수 표식: 경기마다 등번호가 다를 수 있으므로, 분석 팀(home)의 그 선수 플레이를
 * FOCUS 번호로 바꿔 둔다. 그러면 player 인자를 받는 경기 단위 함수를 여러 경기에 그대로 쓴다.
 */
export const FOCUS = -1;

export function focusPlayer(rallies: Rally[], shirt: number): Rally[] {
  return rallies.map((r) => ({
    ...r,
    plays: r.plays.map((p): Play =>
      p.team === 'home' && p.player === shirt ? { ...p, player: FOCUS } : p,
    ),
  }));
}

export interface PlayerTrendPoint {
  matchId: string;
  date: string;
  opponent: TeamRef;
  points: number;
  attackEff: number | null;
  attackN: number;
}

export interface PlayerSummary {
  matches: number;
  sets: number;
  box: SkillBox;
  /** 필터 적용 + 선수 표식(FOCUS)한 랠리 (분석 팀 = home) */
  rallies: Rally[];
  /** 위 + 페이즈 필터를 공격 플레이에만 적용 */
  trend: PlayerTrendPoint[];
}

/** 선수가 나온 경기들 (그 경기의 등번호 포함) */
export function playerSummary(
  entries: { match: OrientedMatch; shirt: number }[],
  playerId: string,
  f: Filters,
): PlayerSummary {
  const sorted = [...entries].sort((a, b) => a.match.date.localeCompare(b.match.date));
  const boxes: SkillBox[] = [];
  const rallies: Rally[] = [];
  const trend: PlayerTrendPoint[] = [];
  let sets = 0;
  for (const { match, shirt } of sorted) {
    const { rallies: rs, sets: s } = filtered(match, f);
    const p = playerBoxes(statsInput(match, rs, s)).home.find((x) => x.playerId === playerId);
    rallies.push(...focusPlayer(rs, shirt));
    if (!p) continue;
    boxes.push(p);
    sets += p.setsPlayed;
    trend.push({
      matchId: match.matchId,
      date: match.date,
      opponent: match.opponent,
      points: p.points,
      attackEff: p.attack.eff,
      attackN: p.attack.n,
    });
  }
  return { matches: trend.length, sets, box: sumBoxes(boxes), rallies, trend };
}

/* ------------------------------------------------------------------ 포지션별 맞춤 (P-3) */

export interface AttackLine {
  key: string;
  n: number;
  kill: number;
  killPct: number | null;
  eff: number | null;
}

function attackLine(key: string, ps: Play[]): AttackLine {
  const kill = ps.filter((p) => p.effect === '#').length;
  const bad = ps.filter((p) => p.effect === '=' || p.effect === '/').length;
  return {
    key,
    n: ps.length,
    kill,
    killPct: pct(kill, ps.length),
    eff: pct(kill - bad, ps.length),
  };
}

const playsOf = (rallies: Rally[], player: number, skill: Play['skill']) =>
  rallies.flatMap((r) =>
    r.plays.filter((p) => p.team === 'home' && p.player === player && p.skill === skill),
  );

/** 콤비별 공격 (OH/OP): 시도 많은 순. 콤비 없음은 "–" */
export function attackByCombination(rallies: Rally[], player = FOCUS): AttackLine[] {
  const by = new Map<string, Play[]>();
  for (const p of playsOf(rallies, player, 'A')) {
    const k = p.combination ?? '–';
    by.set(k, [...(by.get(k) ?? []), p]);
  }
  return [...by]
    .map(([k, ps]) => attackLine(k, ps))
    .sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
}

/** 블로커 수별 공격 (0, 1, 2, 3=3명 이상) */
export function attackByBlockerCount(rallies: Rally[], player = FOCUS): AttackLine[] {
  const by = new Map<number, Play[]>();
  for (const p of playsOf(rallies, player, 'A')) {
    if (p.blockers === null) continue;
    const b = Math.min(p.blockers, 3);
    by.set(b, [...(by.get(b) ?? []), p]);
  }
  return [...by].sort((a, b) => a[0] - b[0]).map(([b, ps]) => attackLine(String(b), ps));
}

/** 속공 (MB): hitType Q 인 공격 (docs/05 §11) */
export function quickAttack(rallies: Rally[], player = FOCUS): AttackLine {
  return attackLine(
    'Q',
    playsOf(rallies, player, 'A').filter((p) => p.hitType === 'Q'),
  );
}

/** 세터 콜 사용 (S): 세트(E) 의 combination 별 횟수와 비율 */
export function setterCallUsage(
  rallies: Rally[],
  player = FOCUS,
): { key: string; n: number; share: number | null }[] {
  const sets = playsOf(rallies, player, 'E');
  const by = new Map<string, number>();
  for (const p of sets) {
    const k = p.combination ?? '–';
    by.set(k, (by.get(k) ?? 0) + 1);
  }
  return [...by]
    .map(([key, n]) => ({ key, n, share: pct(n, sets.length) }))
    .sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
}

/** 서브 낙하 구역 (P-4): 상대 코트 endZone 별 횟수 */
export function serveLandingZones(rallies: Rally[], player = FOCUS): Map<number, number> {
  const out = new Map<number, number>();
  for (const p of playsOf(rallies, player, 'S')) {
    if (p.endZone === null) continue;
    out.set(p.endZone, (out.get(p.endZone) ?? 0) + 1);
  }
  return out;
}
