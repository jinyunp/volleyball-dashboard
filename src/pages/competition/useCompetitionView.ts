// 대회 화면 공통: 팀 이름·별칭(index.json), 필터 적용한 경기 (계산은 엔진 함수만 호출)
import { useMemo } from 'react';
import {
  filterCompetitionMatches,
  playerLookup,
  type Canonical,
  type CompetitionMatch,
} from '../../engine/competition';
import { availableRounds } from '../../engine/filters';
import type { CompetitionDoc, DataIndex, Filters, PlayerMeta, Round } from '../../engine/types';
import { useTeamDisplayName } from '../../i18n/teamName';

export interface CompetitionView {
  doc: CompetitionDoc;
  filters: Filters;
  /** 라운드·상대팀·기간 필터 적용 (순위표 제외 카드용) */
  matches: CompetitionMatch[];
  /** 라운드·기간 필터만 적용 (순위표용, docs/06 §5) */
  standingsMatches: CompetitionMatch[];
  canonical: Canonical;
  teamName: (code: string) => string;
  /** 화면용 약어 (산점도 라벨 등) */
  teamShort: (code: string) => string;
  player: (id: string) => PlayerMeta | undefined;
  /** 이 대회에 나온 팀 (대표 코드) */
  teams: { code: string; name: string }[];
  /** 이 대회의 라운드 (파일 이름에 라운드가 없으면 빈 배열) */
  rounds: Round[];
}

export function useCompetitionView(
  doc: CompetitionDoc,
  index: DataIndex,
  filters: Filters,
): CompetitionView {
  const display = useTeamDisplayName();
  return useMemo(() => {
    const alias = new Map<string, string>();
    const names = new Map<string, string>();
    const shorts = new Map<string, string>();
    for (const t of index.teams) {
      names.set(t.code, display(t.name));
      shorts.set(t.code, t.shortCode);
      for (const a of t.aliases) alias.set(a, t.code);
    }
    const canonical: Canonical = (c) => alias.get(c) ?? c;
    const teamName = (c: string) => names.get(canonical(c)) ?? c;
    const codes = [...new Set(doc.matches.flatMap((m) => [canonical(m.home), canonical(m.away)]))];
    return {
      doc,
      filters,
      matches: filterCompetitionMatches(doc.matches, filters),
      standingsMatches: filterCompetitionMatches(doc.matches, {
        rounds: filters.rounds,
        dateRange: filters.dateRange,
      }),
      canonical,
      teamName,
      teamShort: (c: string) => shorts.get(canonical(c)) ?? c,
      player: playerLookup(index.teams),
      teams: codes
        .map((code) => ({ code, name: teamName(code) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      rounds: availableRounds(doc.matches),
    };
  }, [doc, index, filters, display]);
}
