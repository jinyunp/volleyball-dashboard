// 선수별 플레이 요약 (포지션 판별용). 판별 규칙은 src/config/positions.ts
import { emptyProfile } from '../../config/positions';
import type { PlayProfile, Rally, Side } from '../types';

const LEFT = new Set([4, 7, 5]);
const MIDDLE = new Set([3, 8, 6]);
const RIGHT = new Set([2, 9, 1]);

/** 등번호 → 플레이 요약 (그 팀 플레이만) */
export function playProfiles(rallies: Rally[], side: Side): Map<number, PlayProfile> {
  const out = new Map<number, PlayProfile>();
  for (const r of rallies) {
    for (const p of r.plays) {
      if (p.team !== side) continue;
      let x = out.get(p.player);
      if (!x) out.set(p.player, (x = emptyProfile()));
      if (p.skill === 'E') x.sets++;
      else if (p.skill === 'R') x.receptions++;
      else if (p.skill === 'D') x.digs++;
      else if (p.skill === 'A') {
        x.attacks++;
        if (p.hitType === 'Q') x.quick++;
        if (p.startZone !== null) {
          if (LEFT.has(p.startZone)) x.left++;
          else if (MIDDLE.has(p.startZone)) x.middle++;
          else if (RIGHT.has(p.startZone)) x.right++;
        }
      }
    }
  }
  return out;
}
