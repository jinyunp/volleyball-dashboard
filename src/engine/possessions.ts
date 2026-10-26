// 공격권(possession): 같은 팀이 연속으로 터치한 플레이 묶음 (docs/05 §0)
import type { AttackPhase, Play, Rally, Side } from './types';

export function possessions(plays: Play[]): Play[][] {
  const out: Play[][] = [];
  for (const p of plays) {
    const last = out[out.length - 1];
    if (last && last[0]!.team === p.team) last.push(p);
    else out.push([p]);
  }
  return out;
}

/**
 * 랠리의 페이즈 (side 팀 관점, docs/05 §4.1): 상대가 서브한 랠리 = sideout,
 * side 가 서브한 랠리 = breakpoint. 서브팀이 없는 랠리는 null (페이즈 집계·필터에서 뺀다)
 */
export function rallyPhase(rally: Rally, side: Side): AttackPhase | null {
  if (!rally.serveTeam) return null;
  return rally.serveTeam === side ? 'breakpoint' : 'sideout';
}
