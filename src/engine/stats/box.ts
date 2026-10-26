// 기술별 기본 지표 (docs/05 §1)
import { pct, r1 } from '../round';
import type { Play, Rally, Side, SkillBox } from '../types';

/** 기술(S…) 과 기술+평가(S#…) 별 개수. 없는 키는 0 */
export type Tally = (key: string) => number;

export function tally(plays: Iterable<Play>): Tally {
  const c = new Map<string, number>();
  const inc = (k: string) => c.set(k, (c.get(k) ?? 0) + 1);
  for (const p of plays) {
    inc(p.skill);
    inc(p.skill + p.effect);
  }
  return (k) => c.get(k) ?? 0;
}

/** 세트 성공: E 바로 다음 플레이가 같은 팀의 A# (player 를 주면 그 선수의 세트만) */
export function assists(rallies: Rally[], team: Side, player?: number): number {
  let n = 0;
  for (const r of rallies) {
    const ps = r.plays;
    for (let i = 0; i < ps.length - 1; i++) {
      const p = ps[i]!;
      if (p.team !== team || p.skill !== 'E' || (player !== undefined && p.player !== player)) {
        continue;
      }
      const nx = ps[i + 1]!;
      if (nx.team === team && nx.skill === 'A' && nx.effect === '#') n++;
    }
  }
  return n;
}

/** 박스스코어. setsPlayed 를 주면 세트당 블로킹(block.perSet)을 붙인다 (팀 단위) */
export function skillBox(c: Tally, assist: number, setsPlayed?: number): SkillBox {
  const S = c('S');
  const R = c('R');
  const A = c('A');
  const D = c('D');
  const box: SkillBox = {
    serve: {
      n: S,
      ace: c('S#'),
      err: c('S='),
      acePct: pct(c('S#'), S),
      errPct: pct(c('S='), S),
      eff: pct(c('S#') - c('S='), S),
    },
    reception: {
      n: R,
      perfect: c('R#'),
      positive: c('R#') + c('R+'),
      err: c('R=') + c('R/'),
      perfectPct: pct(c('R#'), R),
      positivePct: pct(c('R#') + c('R+'), R),
      eff: pct(c('R#') + c('R+') - c('R=') - c('R/'), R),
    },
    attack: {
      n: A,
      kill: c('A#'),
      err: c('A='),
      blocked: c('A/'),
      killPct: pct(c('A#'), A),
      eff: pct(c('A#') - c('A=') - c('A/'), A),
    },
    block: { n: c('B'), point: c('B#'), positive: c('B+'), err: c('B=') },
    // 디그 성공: = (실패) 와 / (상대 코트로 넘어감) 를 뺀 모든 디그 (docs/09 Q4)
    dig: { n: D, success: D - c('D=') - c('D/'), successPct: pct(D - c('D=') - c('D/'), D) },
    set: { n: c('E'), assist },
    points: c('A#') + c('B#') + c('S#'),
  };
  if (setsPlayed) box.block.perSet = r1(c('B#') / setsPlayed);
  return box;
}
