// 공격권(possession): 같은 팀이 연속으로 터치한 플레이 묶음 (docs/05 §0)
import type { AttackPhase, Play } from './types';

export function possessions(plays: Play[]): Play[][] {
  const out: Play[][] = [];
  for (const p of plays) {
    const last = out[out.length - 1];
    if (last && last[0]!.team === p.team) last.push(p);
    else out.push([p]);
  }
  return out;
}

/** 공격의 페이즈: 같은 공격권 안에 리시브가 있으면 sideout, 아니면 transition (docs/05 §4.1) */
export function attackPhase(plays: Play[], attack: Play): AttackPhase {
  const poss = possessions(plays).find((ps) => ps.includes(attack));
  return poss?.some((p) => p.skill === 'R') ? 'sideout' : 'transition';
}
