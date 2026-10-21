// 세터 배분과 예측 불가 지수 (docs/05 §5)
import { r1 } from '../round';
import { possessions } from '../possessions';
import type { Rally, SetterContext, SetterDistribution, Side, Target } from '../types';

export const TARGETS: readonly Target[] = ['F', 'B', 'C', 'P', 'S'];
const isTarget = (t: Target | null): t is Target => t !== null && TARGETS.includes(t);

/**
 * 타깃 분포의 정규화 엔트로피 × 100. 높을수록 배분이 고르다.
 * counts 는 처음 나온 순서대로 더한다 (참고 구현과 같은 합산 순서).
 */
export function unpredictability(counts: Iterable<number>): number | null {
  const vs = [...counts];
  const n = vs.reduce((a, b) => a + b, 0);
  if (!n) return null;
  let h = 0;
  for (const v of vs) if (v) h += (v / n) * Math.log2(v / n);
  // 엔트로피는 0 이상. 한 곳뿐이면 -0 이 나오므로 0 으로 (참고 구현도 0.0)
  return r1(((h === 0 ? 0 : -h) / Math.log2(TARGETS.length)) * 100);
}

type Counter = Map<Target, number>;
const bump = (m: Map<string, Counter>, key: string, t: Target) => {
  let c = m.get(key);
  if (!c) m.set(key, (c = new Map()));
  c.set(t, (c.get(t) ?? 0) + 1);
};
const full = (c: Counter): Record<Target, number> =>
  Object.fromEntries(TARGETS.map((t) => [t, c.get(t) ?? 0])) as Record<Target, number>;

export function setterDistribution(
  rallies: Rally[],
  filter?: { player?: number },
): Record<Side, SetterDistribution> {
  const ctx = { home: new Map<string, Counter>(), away: new Map<string, Counter>() };
  const rot = { home: new Map<string, Counter>(), away: new Map<string, Counter>() };

  for (const r of rallies) {
    for (const poss of possessions(r.plays)) {
      poss.forEach((p, k) => {
        if (p.skill !== 'E' || !isTarget(p.targetAttacker)) return;
        if (filter?.player !== undefined && p.player !== filter.player) return;
        // 같은 공격권에서 이 세트 직전의 E 가 아닌 플레이
        let prev = null;
        for (let i = k - 1; i >= 0; i--) {
          if (poss[i]!.skill !== 'E') {
            prev = poss[i]!;
            break;
          }
        }
        const c: SetterContext =
          prev?.skill === 'R'
            ? prev.effect === '#' || prev.effect === '+'
              ? 'recGood'
              : 'recPoor'
            : 'transition';
        bump(ctx[p.team], c, p.targetAttacker);
        bump(ctx[p.team], 'all', p.targetAttacker);
        bump(rot[p.team], String(r.rotation[p.team]), p.targetAttacker);
      });
    }
  }

  const build = (s: Side): SetterDistribution => {
    const byContext: SetterDistribution['byContext'] = {};
    const unpred: SetterDistribution['unpredictability'] = {};
    for (const [k, c] of ctx[s]) {
      byContext[k as SetterContext] = full(c);
      unpred[k as SetterContext] = unpredictability(c.values());
    }
    const byRotation: SetterDistribution['byRotation'] = {};
    for (const [k, c] of [...rot[s]].sort((a, b) => Number(a[0]) - Number(b[0]))) {
      byRotation[k] = full(c);
    }
    return { byContext, byRotation, unpredictability: unpred };
  };
  return { home: build('home'), away: build('away') };
}
