// 세터 배분 워크시트 (docs/05 §5.1)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setterDistribution, TARGETS } from '../../src/engine/analysis/setterDistribution';
import {
  setterWorksheet,
  WORKSHEET_BANDS,
  worksheetBox,
  type WorksheetBand,
} from '../../src/engine/analysis/setterWorksheet';
import { buildMatchDoc } from '../../src/engine/build';
import { FOCUS, focusPlayer, orientRallies } from '../../src/engine/team';
import type { Play, Rally } from '../../src/engine/types';

const doc = buildMatchDoc({
  source: readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8'),
  fileName: 'x.vsm',
  competitionId: 'c',
});
const golden = JSON.parse(readFileSync('tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json', 'utf8'));

const play = (p: Partial<Play> & Pick<Play, 'team' | 'skill' | 'effect'>): Play => ({
  player: 1,
  hitType: null,
  skillType: null,
  combination: null,
  targetAttacker: null,
  startZone: null,
  startSubZone: null,
  endZone: null,
  endSubZone: null,
  blockers: null,
  special: null,
  custom: null,
  time: null,
  originalTime: null,
  code: null,
  ...p,
});
const rally = (plays: Play[], rotation = 1): Rally => ({
  set: 1,
  idx: 1,
  serveTeam: 'away',
  winner: 'home',
  scoreBefore: [0, 0],
  scoreAfter: [1, 0],
  rotation: { home: rotation, away: 1 },
  lineup: { home: [], away: [] },
  plays,
});

describe('setterWorksheet: 한 랠리', () => {
  const R = [
    rally(
      [
        play({ team: 'away', skill: 'S', effect: '-' }),
        play({ team: 'home', skill: 'R', effect: '#', player: 5 }),
        play({
          team: 'home',
          skill: 'E',
          effect: '#',
          player: 3,
          combination: 'KD',
          targetAttacker: 'C',
        }),
        play({ team: 'home', skill: 'A', effect: '#', player: 9 }),
      ],
      6,
    ),
  ];
  const es = setterWorksheet(R, 3);

  it('상황·콜 묶음·세터 위치·방향으로 센다', () => {
    expect(es).toEqual([
      {
        band: 'good',
        call: 'K1D',
        rotation: 6,
        target: 'C',
        sets: 1,
        attacks: 1,
        kill: 1,
        err: 0,
        blocked: 0,
      },
    ]);
  });

  it('칸: 고른 상황·콜·위치만', () => {
    const b = worksheetBox(es, { bands: ['good'], call: 'K1D', rotation: 6 });
    expect(b.sets).toBe(1);
    expect(b.killPct).toBe(100);
    expect(b.eff).toBe(100);
    expect(b.targets.C).toEqual({ sets: 1, dist: 100, killPct: 100 });
    expect(b.targets.F).toEqual({ sets: 0, dist: 0, killPct: null });
    expect(worksheetBox(es, { bands: ['ok'] }).sets).toBe(0);
    expect(worksheetBox(es, { bands: ['good'], rotation: 1 }).sets).toBe(0);
    expect(worksheetBox(es, { bands: ['good'], call: 'K7' }).sets).toBe(0);
  });

  it('다른 선수·상대 팀 세트는 세지 않는다', () => {
    expect(setterWorksheet(R, 4)).toEqual([]);
    expect(setterWorksheet(R, 3, 'away')).toEqual([]);
  });

  it('효율 = (# − = − /) ÷ 공격, 분모에 방향 미기록 세트 포함', () => {
    const plays = (eff: Play['effect'], target: Play['targetAttacker']) => [
      play({ team: 'away', skill: 'S', effect: '-' }),
      play({ team: 'home', skill: 'R', effect: '!' }),
      play({ team: 'home', skill: 'E', effect: '+', player: 3, targetAttacker: target }),
      play({ team: 'home', skill: 'A', effect: eff }),
    ];
    const es2 = setterWorksheet(
      [
        rally(plays('#', 'F')),
        rally(plays('/', 'F')),
        rally(plays('=', 'B')),
        rally(plays('+', null)),
      ],
      3,
    );
    const b = worksheetBox(es2, { bands: ['ok'] });
    expect(b.sets).toBe(4);
    expect(b.killPct).toBe(25);
    expect(b.eff).toBe(-25);
    expect(b.targets.F).toEqual({ sets: 2, dist: 50, killPct: 50 });
    expect(b.targets.B.dist).toBe(25);
  });
});

describe('setterWorksheet: 픽스처 검산 (docs/05 §5 세터 배분과 같은 수)', () => {
  const bySetter = (rallies: Rally[], shirt: number) => {
    const R = focusPlayer(rallies, shirt);
    const es = setterWorksheet(R, FOCUS);
    const sd = setterDistribution(R, { player: FOCUS }).home.byContext;
    return { es, sd };
  };
  const ctx: Record<string, WorksheetBand[]> = {
    all: [...WORKSHEET_BANDS],
    recGood: ['good'],
    recPoor: ['ok', 'poor'],
    transition: ['transition'],
  };

  for (const side of ['home', 'away'] as const) {
    const rallies = orientRallies(doc.rallies, side);
    const setters = golden.players[side]
      .filter((p: { set: { n: number } }) => p.set.n > 0)
      .map((p: { shirtNumber: number }) => p.shirtNumber) as number[];

    it(`${side}: 상황 × 방향 세트 수가 세터 배분과 같고, 세트 합이 박스스코어와 같다`, () => {
      for (const shirt of setters) {
        const { es, sd } = bySetter(rallies, shirt);
        for (const [c, bands] of Object.entries(ctx)) {
          for (const t of TARGETS) {
            const got = es
              .filter((e) => bands.includes(e.band) && e.target === t)
              .reduce((a, e) => a + e.sets, 0);
            expect(got, `${shirt} ${c} ${t}`).toBe(sd[c as keyof typeof sd]?.[t] ?? 0);
          }
        }
        const n = golden.players[side].find((p: { shirtNumber: number }) => p.shirtNumber === shirt)
          .set.n;
        expect(worksheetBox(es, { bands: WORKSHEET_BANDS }).sets, `#${shirt}`).toBe(n);
      }
    });
  }
});
