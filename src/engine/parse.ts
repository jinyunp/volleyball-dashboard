// vsm 원문 → 형식 검사된 원시 구조 (docs/03). 알 수 없는 키는 무시하고 보존한다.
import type { DataWarning } from './types';

export interface VsmPlay {
  team: string;
  player: string;
  skill: string;
  effect: string;
  hitType?: string;
  skillType?: string;
  combination?: string;
  targetAttacker?: string;
  startZone?: number;
  startSubZone?: string;
  endZone?: number;
  endSubZone?: string;
  players?: number;
  special?: string;
  custom?: string;
  code?: string;
  time?: number;
  originalTime?: number;
}

export interface VsmLineupSide {
  positions: Record<string, number>;
  setterAt: number;
}

export interface VsmEvent {
  lineup: { home: VsmLineupSide; away: VsmLineupSide };
  score?: { home: number; away: number };
  exchange?: { plays: VsmPlay[]; point: string };
  timeout?: { team: string };
  substitution?: { team: string; playerIn: number; playerOut: number };
}

export interface VsmSet {
  score: { home: number; away: number };
  startingLineup: { home: VsmLineupSide; away: VsmLineupSide };
  events: VsmEvent[];
}

export interface VsmPlayer {
  shirtNumber: number;
  code?: string;
  lastName?: string;
  firstName?: string;
  position?: number;
  isForeign?: boolean;
}

export interface VsmTeam {
  code: string;
  shortCode?: string;
  name: string;
  libero?: number[];
  players: VsmPlayer[];
}

export interface VsmFile {
  gameType?: string;
  version?: number;
  startDate: string;
  createdAt?: string;
  comment?: string;
  setterCalls?: { code: string; name: string }[];
  attackCombinations?: {
    code: string;
    name: string;
    hitType?: string;
    targetAttacker?: string;
    start?: { zone?: number; subZone?: string };
  }[];
  team: { home: VsmTeam; away: VsmTeam };
  scout: { sets: VsmSet[]; video?: { path?: string } };
}

/** 파일 전체를 읽을 수 없을 때. 동기화는 이 파일만 PARSE_ERROR 로 건너뛴다 */
export class VsmParseError extends Error {
  override name = 'VsmParseError';
}

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

function require_(cond: unknown, what: string): asserts cond {
  if (!cond) throw new VsmParseError(what);
}

/** vsm 텍스트(또는 이미 JSON.parse 한 값)를 검사한다. 이후 단계가 기대는 최소 구조만 확인한다 */
export function parseVsm(input: string | unknown): { vsm: VsmFile; warnings: DataWarning[] } {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      // BOM 이 붙은 파일도 읽는다
      raw = JSON.parse(input.replace(/^\uFEFF/, ''));
    } catch (e) {
      throw new VsmParseError(`invalid JSON: ${(e as Error).message}`);
    }
  }
  require_(isObj(raw), 'not an object');
  require_(typeof raw.startDate === 'string', 'missing startDate');
  const team = raw.team;
  require_(isObj(team) && isObj(team.home) && isObj(team.away), 'missing team.home/away');
  for (const side of ['home', 'away'] as const) {
    const t = team[side] as Record<string, unknown>;
    require_(typeof t.code === 'string', `missing team.${side}.code`);
    require_(Array.isArray(t.players), `missing team.${side}.players`);
  }
  const scout = raw.scout;
  require_(isObj(scout) && Array.isArray(scout.sets), 'missing scout.sets');
  scout.sets.forEach((s: unknown, i: number) => {
    require_(isObj(s) && Array.isArray(s.events) && isObj(s.score), `invalid set ${i + 1}`);
  });

  const warnings: DataWarning[] = [];
  if (raw.version !== 1) {
    warnings.push({ code: 'UNKNOWN_VERSION', detail: { version: raw.version ?? null } });
  }
  return { vsm: raw as unknown as VsmFile, warnings };
}
