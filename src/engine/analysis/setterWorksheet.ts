// 세터 배분 워크시트 (DataVolley "Setter Dist." 양식, docs/05 §5.1)
// 세트(E)를 리시브 상황 × 세터 콜 묶음 × 세터 위치 × 토스 방향으로 나누고,
// 세트 바로 다음 같은 팀 공격(A)의 결과를 함께 센다.
import { WORKSHEET_CALL_GROUPS } from '../../config/setterWorksheet';
import { possessions } from '../possessions';
import { pct } from '../round';
import type { Play, Rally, Side, Target } from '../types';

/** 세트 직전 상황: 리시브 #·+ / 리시브 ! / 리시브 -·/·= / 리시브가 아님(디그·프리볼 등) */
export type WorksheetBand = 'good' | 'ok' | 'poor' | 'transition';
export const WORKSHEET_BANDS: readonly WorksheetBand[] = ['good', 'ok', 'poor', 'transition'];

/** 워크시트 열: 레프트 · 속공 · 파이프 · 라이트 */
export const WORKSHEET_TARGETS = ['F', 'C', 'P', 'B'] as const;
export type WorksheetTarget = (typeof WORKSHEET_TARGETS)[number];

export interface WorksheetCount {
  /** 세트 수 */
  sets: number;
  /** 세트 바로 다음 같은 팀 공격 수 */
  attacks: number;
  kill: number;
  err: number;
  blocked: number;
}

export interface WorksheetEntry extends WorksheetCount {
  band: WorksheetBand;
  /** 콜 묶음 ID (config/setterWorksheet), 묶음에 없는 콜·콜 없음은 null */
  call: string | null;
  /** 세터 위치 (그 팀 rotation = setterAt) */
  rotation: number;
  /** 토스 방향 (세터 2단 S, 미기록 null 포함) */
  target: Target | null;
}

const bandOf = (prev: Play | null): WorksheetBand => {
  if (prev?.skill !== 'R') return 'transition';
  if (prev.effect === '#' || prev.effect === '+') return 'good';
  return prev.effect === '!' ? 'ok' : 'poor';
};

const callOf = (code: string | null): string | null =>
  code === null ? null : (WORKSHEET_CALL_GROUPS.find((g) => g.codes.includes(code))?.id ?? null);

/** side 팀 player 의 세트를 칸별로 센다. 같은 칸은 하나로 합친다 */
export function setterWorksheet(
  rallies: Rally[],
  player: number,
  side: Side = 'home',
): WorksheetEntry[] {
  const acc = new Map<string, WorksheetEntry>();
  for (const r of rallies) {
    for (const poss of possessions(r.plays)) {
      if (poss[0]!.team !== side) continue;
      poss.forEach((p, k) => {
        if (p.skill !== 'E' || p.player !== player) return;
        // 같은 공격권에서 이 세트 직전의 E 가 아닌 플레이 (docs/05 §5 와 같은 규칙)
        let prev: Play | null = null;
        for (let i = k - 1; i >= 0; i--) {
          if (poss[i]!.skill !== 'E') {
            prev = poss[i]!;
            break;
          }
        }
        const e: Omit<WorksheetEntry, keyof WorksheetCount> = {
          band: bandOf(prev),
          call: callOf(p.combination),
          rotation: r.rotation[side],
          target: p.targetAttacker,
        };
        const key = `${e.band}|${e.call}|${e.rotation}|${e.target}`;
        let v = acc.get(key);
        if (!v) acc.set(key, (v = { ...e, sets: 0, attacks: 0, kill: 0, err: 0, blocked: 0 }));
        v.sets++;
        const next = poss[k + 1];
        if (next?.skill === 'A') {
          v.attacks++;
          if (next.effect === '#') v.kill++;
          else if (next.effect === '=') v.err++;
          else if (next.effect === '/') v.blocked++;
        }
      });
    }
  }
  return [...acc.values()];
}

export interface WorksheetTargetCell {
  sets: number;
  /** 배분 % = 이 방향 세트 ÷ 칸 전체 세트 (세터 2단·방향 미기록도 분모에 든다) */
  dist: number | null;
  /** 다음 공격 성공률 */
  killPct: number | null;
}

export interface WorksheetBox {
  sets: number;
  attacks: number;
  killPct: number | null;
  /** (# − = − /) ÷ 공격 */
  eff: number | null;
  targets: Record<WorksheetTarget, WorksheetTargetCell>;
}

const sum = (es: WorksheetEntry[]): WorksheetCount =>
  es.reduce(
    (a, e) => ({
      sets: a.sets + e.sets,
      attacks: a.attacks + e.attacks,
      kill: a.kill + e.kill,
      err: a.err + e.err,
      blocked: a.blocked + e.blocked,
    }),
    { sets: 0, attacks: 0, kill: 0, err: 0, blocked: 0 },
  );

/** 워크시트 한 칸: 고른 상황들 × (콜 묶음) × (세터 위치). call·rotation 을 빼면 전체 */
export function worksheetBox(
  entries: WorksheetEntry[],
  sel: { bands: readonly WorksheetBand[]; call?: string; rotation?: number },
): WorksheetBox {
  const es = entries.filter(
    (e) =>
      sel.bands.includes(e.band) &&
      (sel.call === undefined || e.call === sel.call) &&
      (sel.rotation === undefined || e.rotation === sel.rotation),
  );
  const all = sum(es);
  const targets = Object.fromEntries(
    WORKSHEET_TARGETS.map((t) => {
      const c = sum(es.filter((e) => e.target === t));
      return [t, { sets: c.sets, dist: pct(c.sets, all.sets), killPct: pct(c.kill, c.attacks) }];
    }),
  ) as Record<WorksheetTarget, WorksheetTargetCell>;
  return {
    sets: all.sets,
    attacks: all.attacks,
    killPct: pct(all.kill, all.attacks),
    eff: pct(all.kill - all.err - all.blocked, all.attacks),
    targets,
  };
}
