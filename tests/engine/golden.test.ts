// 기준값 테스트: tests/golden/*.expected.json (reference/reference_metrics.py 로 생성) 과 엔진 결과가 같아야 한다.
// 다르면 기준값이 아니라 엔진을 고친다 (CLAUDE.md 2).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { receptionZones } from '../../src/engine/analysis/serveTargets';
import { buildMatchDoc } from '../../src/engine/build';
import type { MatchDoc, Side, SkillBox } from '../../src/engine/types';

const FIXTURE = '46_HYUNDAI_vs_TIANJIN';
const golden = JSON.parse(readFileSync(`tests/golden/${FIXTURE}.expected.json`, 'utf8'));
const doc = buildMatchDoc({
  source: readFileSync(`tests/fixtures/${FIXTURE}.vsm`, 'utf8'),
  fileName: `${FIXTURE}.vsm`,
  competitionId: 'c_fixture',
});

const SIDES: Side[] = ['home', 'away'];
const bySide = <T>(f: (s: Side) => T) => ({ home: f('home'), away: f('away') });

const pickBox = (b: SkillBox): SkillBox => ({
  serve: b.serve,
  reception: b.reception,
  attack: b.attack,
  block: b.block,
  dig: b.dig,
  set: b.set,
  points: b.points,
});

/** MatchDoc → 기준값 파일과 같은 모양 */
function toGoldenShape(d: MatchDoc) {
  const t = d.stats.teams;
  return {
    meta: {
      date: d.meta.date,
      home: d.meta.home.name,
      away: d.meta.away.name,
      homeCode: d.meta.home.code,
      awayCode: d.meta.away.code,
      sets: d.meta.setScores,
      rallies: d.rallies.length,
      timeouts: d.events.filter((e) => e.type === 'timeout').length,
      substitutions: d.events.filter((e) => e.type === 'substitution').length,
    },
    warnings: d.meta.warnings.map((w) => ({ code: w.code, ...w.detail })),
    matchSummary: d.meta.summary,
    // 참고 구현은 0 인 원천을 키로 두지 않는다
    pointSources: bySide((s) =>
      Object.fromEntries(Object.entries(t[s].pointSources).filter(([, v]) => v > 0)),
    ),
    teams: bySide((s) => pickBox(t[s])),
    players: bySide((s) =>
      d.stats.players[s].map((p) => {
        const info = d.rosters[s].find((r) => r.shirtNumber === p.shirtNumber);
        return {
          shirtNumber: p.shirtNumber,
          code: info?.code ?? null,
          name: info?.name ?? '?',
          positionCode: info?.positionCode ?? null,
          ...pickBox(p),
        };
      }),
    ),
    sideoutBreak: bySide((s) => ({
      sideout: t[s].sideout,
      break: t[s].break,
      rotations: t[s].rotations,
    })),
    phase: bySide((s) => t[s].phase),
    clutch: bySide((s) => t[s].clutch),
    setterDistribution: bySide((s) => t[s].setterDistribution),
    attackByBlockers: bySide((s) => t[s].attackByBlockers),
  };
}

const actual = toGoldenShape(doc);
const SECTIONS = [
  'meta',
  'warnings',
  'matchSummary',
  'pointSources',
  'teams',
  'players',
  'sideoutBreak',
  'phase',
  'clutch',
  'setterDistribution',
  'attackByBlockers',
] as const;

describe(`기준값 ${FIXTURE}`, () => {
  for (const key of SECTIONS) {
    it(key, () => {
      expect(golden[key], `기준값에 ${key} 가 없음`).toBeDefined();
      expect(actual[key]).toEqual(golden[key]);
    });
  }

  // docs/08 M1 완료 기준
  it('홈 전체득점 87, 원정 89 / 홈 사이드아웃 68.5% / MATCH_INCOMPLETE 1개', () => {
    expect(doc.meta.summary.home.totalPoints).toBe(87);
    expect(doc.meta.summary.away.totalPoints).toBe(89);
    expect(doc.stats.teams.home.sideout.pct).toBe(68.5);
    expect(doc.meta.warnings.filter((w) => w.code === 'MATCH_INCOMPLETE')).toHaveLength(1);
    expect(doc.meta.result).toBe('incomplete');
  });

  // M3: 코트 히트맵에 쓰는 리시브 구역 (docs/05 §10)
  it('receptionZones', () => {
    expect(receptionZones(doc.rallies)).toEqual(golden.receptionZones);
  });

  it('전체득점 = 세트 점수 합', () => {
    SIDES.forEach((s, i) => {
      const sum = doc.meta.setScores.reduce((a, sc) => a + sc[i]!, 0);
      expect(doc.meta.summary[s].totalPoints).toBe(sum);
    });
  });
});
