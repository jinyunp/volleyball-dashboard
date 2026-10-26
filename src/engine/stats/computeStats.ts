// 경기 단위 통계 (필터 없음) → MatchStats (docs/04 §4)
import { setterDistribution } from '../analysis/setterDistribution';
import { playerId, SIDES } from '../normalize';
import type { MatchStats, Play, PlayerMeta, Rally, Side, SkillBox } from '../types';
import { attackByBlockers } from './blockers';
import { assists, skillBox, tally } from './box';
import { clutch } from './clutch';
import { phaseSplit } from './phase';
import { pointSources } from './pointSources';
import { sideoutBreak } from './sideout';

export interface StatsInput {
  rallies: Rally[];
  /** 경기 세트 수 (팀 세트당 블로킹 분모) */
  setsPlayed: number;
  teamCodes: Record<Side, string>;
  rosters: Record<Side, PlayerMeta[]>;
}

/** 팀 박스스코어 (세트당 블로킹 포함) */
export function teamBoxes(rallies: Rally[], setsPlayed: number): Record<Side, SkillBox> {
  const out = {} as Record<Side, SkillBox>;
  for (const s of SIDES) {
    const plays = rallies.flatMap((r) => r.plays.filter((p) => p.team === s));
    out[s] = skillBox(tally(plays), assists(rallies, s), setsPlayed);
  }
  return out;
}

/** 플레이가 있는 선수만, 득점 많은 순 → 등번호 순 */
export function playerBoxes(input: StatsInput): MatchStats['players'] {
  const { rallies, teamCodes, rosters } = input;
  const out = {} as MatchStats['players'];
  for (const s of SIDES) {
    const plays = new Map<number, Play[]>();
    const sets = new Map<number, Set<number>>();
    const seen = (no: number, set: number) => {
      let x = sets.get(no);
      if (!x) sets.set(no, (x = new Set()));
      x.add(set);
    };
    for (const r of rallies) {
      for (const no of r.lineup[s]) seen(no, r.set);
      for (const p of r.plays) {
        if (p.team !== s) continue;
        let ps = plays.get(p.player);
        if (!ps) plays.set(p.player, (ps = []));
        ps.push(p);
        seen(p.player, r.set);
      }
    }
    const byNo = new Map(rosters[s].map((p) => [p.shirtNumber, p]));
    out[s] = [...plays]
      .map(([no, ps]) => ({
        ...skillBox(tally(ps), assists(rallies, s, no)),
        playerId: byNo.get(no)?.id ?? playerId(teamCodes[s], null, no),
        shirtNumber: no,
        setsPlayed: sets.get(no)?.size ?? 0,
      }))
      .sort((a, b) => b.points - a.points || a.shirtNumber - b.shirtNumber);
  }
  return out;
}

export function computeStats(input: StatsInput): MatchStats {
  const { rallies, setsPlayed } = input;
  const boxes = teamBoxes(rallies, setsPlayed);
  const src = pointSources(rallies);
  const sob = sideoutBreak(rallies);
  const ph = phaseSplit(rallies);
  const cl = clutch(rallies);
  const sd = setterDistribution(rallies);
  const blk = attackByBlockers(rallies);

  const teams = {} as MatchStats['teams'];
  for (const s of SIDES) {
    teams[s] = {
      ...boxes[s],
      ...sob[s],
      pointSources: src[s],
      setsPlayed,
      phase: ph[s],
      clutch: cl[s],
      setterDistribution: sd[s],
      attackByBlockers: blk[s],
    };
  }
  return { teams, players: playerBoxes(input) };
}
