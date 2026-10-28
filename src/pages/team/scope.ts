// 팀·선수 화면 공통: 팀 별칭, 대회 범위(?c=), 상대팀·기간 필터, 경기 불러오기 → 분석 팀 관점 경기
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useMatches } from '../../data/queries';
import { availableRounds, matchPassesFilters } from '../../engine/filters';
import { orientMatch, type OrientedMatch } from '../../engine/team';
import type {
  DataIndex,
  Filters,
  MatchMeta,
  PlayerMeta,
  Round,
  Side,
  TeamMeta,
} from '../../engine/types';
import { useTeamDisplayName } from '../../i18n/teamName';

export const ALL_SCOPE = 'all';

export interface TeamScope {
  team: TeamMeta;
  /** 이 팀으로 볼 코드 (대표 코드 + 별칭) */
  codes: Set<string>;
  /** 현재 범위 값 (대회 ID 또는 all) */
  scope: string;
  setScope: (v: string) => void;
  /** 팀이 나온 대회 (최근 순) */
  competitions: DataIndex['competitions'];
  /** 범위 안 대회 ID */
  competitionIds: string[];
  /** 범위 + 상대팀·기간 필터를 통과한 경기 (날짜순) */
  metas: MatchMeta[];
  sideOf: (m: MatchMeta) => Side;
  /** 상대팀 후보 (대표 코드) */
  opponents: { code: string; name: string }[];
  /** 범위 안 경기의 라운드 (파일 이름에 라운드가 없으면 빈 배열) */
  rounds: Round[];
  canonical: (code: string) => string;
  teamName: (code: string) => string;
}

/** 대회 범위에 나온 팀 (대표 코드). all 이면 모든 팀 */
export function teamsInScope(index: DataIndex, scope: string): TeamMeta[] {
  const codes = codesInScope(index, scope);
  if (!codes) return index.teams;
  return index.teams.filter((t) => codes.has(t.code) || t.aliases.some((a) => codes.has(a)));
}

/** 대회 범위에 나온 팀 코드 (별칭 포함, 원래 코드). all 이면 null = 전부 */
function codesInScope(index: DataIndex, scope: string): Set<string> | null {
  if (scope === ALL_SCOPE) return null;
  return new Set(
    index.matches
      .filter((m) => m.competitionId === scope)
      .flatMap((m) => [m.home.code, m.away.code]),
  );
}

/** 선수 ID 의 원래 팀 코드 (`KB26:HTE-96` → KB26) */
export const playerTeamCode = (id: string) => id.slice(0, id.indexOf(':'));

/**
 * 대회 범위에 나온 그 팀 선수 (등번호순). all 이면 팀 전체.
 * 선수 ID 는 그 경기의 원래 팀 코드로 시작하므로, 범위에 나온 팀 코드로 고른다 (docs/09 Q11).
 */
export function playersInScope(index: DataIndex, team: TeamMeta, scope: string): PlayerMeta[] {
  const codes = codesInScope(index, scope);
  return team.players
    .filter((p) => !codes || codes.has(playerTeamCode(p.id)))
    .sort((a, b) => a.shirtNumber - b.shirtNumber);
}

/** 그 팀 코드가 나온 가장 최근 대회 (선수 화면 기본 범위) */
export function latestCompetitionOf(index: DataIndex, teamCode: string): string | undefined {
  let best: MatchMeta | undefined;
  for (const m of index.matches)
    if ((m.home.code === teamCode || m.away.code === teamCode) && (!best || m.date > best.date))
      best = m;
  return best?.competitionId;
}

/** 가장 최근 경기가 있는 대회 (선수를 고르기 전 기본 범위) */
export function latestCompetition(index: DataIndex): string {
  let best: MatchMeta | undefined;
  for (const m of index.matches) if (!best || m.date > best.date) best = m;
  return best?.competitionId ?? ALL_SCOPE;
}

/**
 * @param preferred ?c= 가 없을 때 기본 범위 (선수 화면: 그 선수의 원래 팀 코드가 나온 최근 대회).
 *   없으면 팀이 나온 가장 최근 대회
 */
export function useTeamScope(
  index: DataIndex,
  team: TeamMeta,
  filters: Filters,
  preferred?: string,
): TeamScope {
  const [params, setParams] = useSearchParams();
  const param = params.get('c');
  const display = useTeamDisplayName();

  const base = useMemo(() => {
    const alias = new Map<string, string>();
    const names = new Map<string, string>();
    for (const t of index.teams) {
      names.set(t.code, display(t.name));
      for (const a of t.aliases) alias.set(a, t.code);
    }
    const canonical = (c: string) => alias.get(c) ?? c;
    const codes = new Set([team.code, ...team.aliases]);
    const mine = index.matches.filter((m) => codes.has(m.home.code) || codes.has(m.away.code));
    const lastDate = new Map<string, string>();
    for (const m of mine) {
      const d = lastDate.get(m.competitionId);
      if (!d || m.date > d) lastDate.set(m.competitionId, m.date);
    }
    const competitions = index.competitions
      .filter((c) => lastDate.has(c.id))
      .sort((a, b) => lastDate.get(b.id)!.localeCompare(lastDate.get(a.id)!));
    return {
      canonical,
      codes,
      mine,
      competitions,
      teamName: (c: string) => names.get(canonical(c)) ?? c,
    };
  }, [index, team, display]);

  const valid = (v: string | null | undefined): v is string =>
    v === ALL_SCOPE || base.competitions.some((c) => c.id === v);
  const scope = valid(param)
    ? param
    : valid(preferred)
      ? preferred
      : (base.competitions[0]?.id ?? ALL_SCOPE);
  const competitionIds = scope === ALL_SCOPE ? base.competitions.map((c) => c.id) : [scope];

  const inScope = base.mine.filter((m) => competitionIds.includes(m.competitionId));
  const sideOf = (m: MatchMeta): Side => (base.codes.has(m.home.code) ? 'home' : 'away');
  const metas = inScope
    .filter((m) =>
      matchPassesFilters(
        {
          date: m.date,
          round: m.round,
          home: base.canonical(m.home.code),
          away: base.canonical(m.away.code),
        },
        filters,
        team.code,
      ),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const opponents = [
    ...new Set(inScope.map((m) => base.canonical(m[sideOf(m) === 'home' ? 'away' : 'home'].code))),
  ]
    .map((code) => ({ code, name: base.teamName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const setScope = (v: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('c', v);
        return next;
      },
      { replace: true },
    );

  return {
    team,
    codes: base.codes,
    scope,
    setScope,
    competitions: base.competitions,
    competitionIds,
    metas,
    sideOf,
    opponents,
    rounds: availableRounds(inScope),
    canonical: base.canonical,
    teamName: base.teamName,
  };
}

/** 범위 안 경기를 불러와 분석 팀 관점으로 돌린다. opponents = 같은 경기를 상대팀 관점으로 */
export function useOrientedMatches(scope: TeamScope): {
  matches: OrientedMatch[] | undefined;
  opponents: OrientedMatch[] | undefined;
  loaded: number;
  total: number;
  error: unknown;
} {
  const res = useMatches(scope.metas.map((m) => m.id));
  const oriented = useMemo(() => {
    if (!res.data) return { matches: undefined, opponents: undefined };
    const sideOf = (home: string): 'home' | 'away' => (scope.codes.has(home) ? 'home' : 'away');
    return {
      matches: res.data.map((doc) => orientMatch(doc, sideOf(doc.meta.home.code))),
      opponents: res.data.map((doc) =>
        orientMatch(doc, sideOf(doc.meta.home.code) === 'home' ? 'away' : 'home'),
      ),
    };
  }, [res.data, scope.codes]);
  return { ...oriented, loaded: res.loaded, total: res.total, error: res.error };
}

/** index.json 에서 팀 찾기 (대표 코드 또는 별칭) */
export function findTeam(index: DataIndex, code: string | undefined): TeamMeta | undefined {
  if (!code) return undefined;
  return index.teams.find((t) => t.code === code || t.aliases.includes(code));
}
