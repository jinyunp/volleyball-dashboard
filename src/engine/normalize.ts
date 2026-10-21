// 원시 구조 → 정규화된 랠리·이벤트·명단 (docs/03 §4 시점 규칙, docs/04)
import { mapPosition } from '../config/positions';
import { VsmParseError, type VsmFile, type VsmLineupSide, type VsmPlay } from './parse';
import type {
  DataWarning,
  Effect,
  MatchDoc,
  MatchEvent,
  Play,
  PlayerMeta,
  Rally,
  SetDoc,
  Side,
  Skill,
  SubZone,
  Target,
  TeamRef,
} from './types';

export const SIDES = ['home', 'away'] as const;
export const OPP: Record<Side, Side> = { home: 'away', away: 'home' };

const SIDE_CODE: Record<string, Side> = { '*': 'home', a: 'away' };
const SKILLS = new Set<string>(['S', 'R', 'E', 'A', 'B', 'D', 'F']);
const EFFECTS = new Set<string>(['#', '+', '!', '-', '/', '=']);
const SUB_ZONES = new Set<string>(['A', 'B', 'C', 'D']);
const TARGETS = new Set<string>(['F', 'B', 'C', 'P', 'S']);

export interface NormalizedTeam extends TeamRef {
  libero: number[];
}

export interface NormalizedMatch {
  teams: Record<Side, NormalizedTeam>;
  rosters: Record<Side, PlayerMeta[]>;
  sets: SetDoc[];
  rallies: Rally[];
  events: MatchEvent[];
  dictionaries: MatchDoc['dictionaries'];
  videoPath: string | null;
  warnings: DataWarning[];
}

function side(code: string, where: string): Side {
  const s = SIDE_CODE[code];
  if (!s) throw new VsmParseError(`unknown team code "${code}" in ${where}`);
  return s;
}

const orNull = <T>(x: T | undefined): T | null => (x === undefined ? null : x);
const subZone = (x: string | undefined): SubZone | null =>
  x !== undefined && SUB_ZONES.has(x) ? (x as SubZone) : null;
const target = (x: string | undefined): Target | null =>
  x !== undefined && TARGETS.has(x) ? (x as Target) : null;

/** 코트 위치 P1..P6 → 등번호 배열 */
function lineupArray(l: VsmLineupSide): number[] {
  return [1, 2, 3, 4, 5, 6].map((i) => l.positions[String(i)] ?? 0);
}

function normalizePlay(p: VsmPlay, where: string): Play {
  const player = Number.parseInt(p.player, 10);
  if (Number.isNaN(player)) throw new VsmParseError(`invalid player "${p.player}" in ${where}`);
  if (!SKILLS.has(p.skill)) throw new VsmParseError(`invalid skill "${p.skill}" in ${where}`);
  if (!EFFECTS.has(p.effect)) throw new VsmParseError(`invalid effect "${p.effect}" in ${where}`);
  return {
    team: side(p.team, where),
    player,
    skill: p.skill as Skill,
    effect: p.effect as Effect,
    hitType: orNull(p.hitType),
    skillType: orNull(p.skillType),
    combination: orNull(p.combination),
    targetAttacker: target(p.targetAttacker),
    startZone: orNull(p.startZone),
    startSubZone: subZone(p.startSubZone),
    endZone: orNull(p.endZone),
    endSubZone: subZone(p.endSubZone),
    blockers: orNull(p.players),
    special: orNull(p.special),
    custom: orNull(p.custom),
    time: orNull(p.time),
    originalTime: orNull(p.originalTime),
    code: orNull(p.code),
  };
}

export function playerId(teamCode: string, code: string | null, shirtNumber: number): string {
  return code ? `${teamCode}:${code}` : `${teamCode}:#${shirtNumber}`;
}

export function normalize(vsm: VsmFile): NormalizedMatch {
  const warnings: DataWarning[] = [];

  const teams = {} as Record<Side, NormalizedTeam>;
  const rosters = {} as Record<Side, PlayerMeta[]>;
  for (const s of SIDES) {
    const t = vsm.team[s];
    const libero = t.libero ?? [];
    teams[s] = { code: t.code, shortCode: t.shortCode ?? t.code, name: t.name, libero };
    rosters[s] = t.players.map((p) => {
      const isLibero = libero.includes(p.shirtNumber);
      const positionCode = p.position ?? null;
      return {
        id: playerId(t.code, p.code ?? null, p.shirtNumber),
        code: p.code ?? null,
        shirtNumber: p.shirtNumber,
        name: `${p.lastName ?? '?'} ${p.firstName ?? ''}`.trim(),
        positionCode,
        position: mapPosition(positionCode, isLibero),
        isForeign: !!p.isForeign,
        isLibero,
      };
    });
  }

  const sets: SetDoc[] = [];
  const rallies: Rally[] = [];
  const events: MatchEvent[] = [];

  vsm.scout.sets.forEach((s, i) => {
    const setNo = i + 1;
    sets.push({
      set: setNo,
      score: [s.score.home, s.score.away],
      startingRotation: {
        home: s.startingLineup.home.setterAt,
        away: s.startingLineup.away.setterAt,
      },
      startingLineup: {
        home: lineupArray(s.startingLineup.home),
        away: lineupArray(s.startingLineup.away),
      },
    });

    // 랠리 이벤트의 score = 랠리 후 점수. 랠리 전 점수 = 직전 랠리의 score (세트 첫 랠리 0:0)
    let prev: [number, number] = [0, 0];
    let idx = 0;
    for (const e of s.events) {
      if (e.exchange) {
        idx += 1;
        const where = `set ${setNo} rally ${idx}`;
        const plays = e.exchange.plays.map((p) => normalizePlay(p, where));
        if (!e.score) throw new VsmParseError(`missing score in ${where}`);
        const after: [number, number] = [e.score.home, e.score.away];
        rallies.push({
          set: setNo,
          idx,
          serveTeam: plays[0]?.skill === 'S' ? plays[0].team : null,
          winner: side(e.exchange.point, where),
          scoreBefore: prev,
          scoreAfter: after,
          rotation: { home: e.lineup.home.setterAt, away: e.lineup.away.setterAt },
          lineup: { home: lineupArray(e.lineup.home), away: lineupArray(e.lineup.away) },
          plays,
        });
        prev = after;
      } else if (e.timeout) {
        events.push({
          type: 'timeout',
          set: setNo,
          afterRally: idx,
          team: side(e.timeout.team, `set ${setNo} timeout`),
          score: [...prev],
        });
      } else if (e.substitution) {
        const sb = e.substitution;
        events.push({
          type: 'substitution',
          set: setNo,
          afterRally: idx,
          team: side(sb.team, `set ${setNo} substitution`),
          score: [...prev],
          playerIn: sb.playerIn,
          playerOut: sb.playerOut,
        });
      }
    }
  });

  // 경고: 서브 없는 랠리, 명단에 없는 선수
  const noServe = rallies.filter((r) => r.serveTeam === null).length;
  if (noServe) warnings.push({ code: 'RALLY_WITHOUT_SERVE', detail: { n: noServe } });

  const known = {
    home: new Set(rosters.home.map((p) => p.shirtNumber)),
    away: new Set(rosters.away.map((p) => p.shirtNumber)),
  };
  const unknown = new Set<string>();
  for (const r of rallies) {
    for (const p of r.plays) {
      const key = `${p.team}:${p.player}`;
      if (!known[p.team].has(p.player) && !unknown.has(key)) {
        unknown.add(key);
        warnings.push({
          code: 'UNKNOWN_PLAYER',
          detail: { team: teams[p.team].code, no: p.player },
        });
      }
    }
  }

  return {
    teams,
    rosters,
    sets,
    rallies,
    events,
    dictionaries: {
      attackCombinations: (vsm.attackCombinations ?? []).map((c) => ({
        code: c.code,
        name: c.name,
        hitType: c.hitType ?? '',
        target: target(c.targetAttacker),
        zone: c.start?.zone ?? 0,
        subZone: subZone(c.start?.subZone),
      })),
      setterCalls: (vsm.setterCalls ?? []).map((c) => ({ code: c.code, name: c.name })),
    },
    videoPath: vsm.scout.video?.path ?? null,
    warnings,
  };
}
