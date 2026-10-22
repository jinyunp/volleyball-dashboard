// 기준값 파일이 다루지 않는 경계·경고 경로 (docs/03 §6, docs/05 §0)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildMatchDoc, makeMatchId, matchResult } from '../../src/engine/build';
import { kstDate } from '../../src/engine/dates';
import { parseVsm, VsmParseError } from '../../src/engine/parse';
import { possessions } from '../../src/engine/possessions';
import { pct, r1 } from '../../src/engine/round';
import { scoreState } from '../../src/engine/stats/clutch';
import { unpredictability } from '../../src/engine/analysis/setterDistribution';
import type { Play, Rally } from '../../src/engine/types';

const FIXTURE_TEXT = readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8');
const fixture = () => JSON.parse(FIXTURE_TEXT);
const build = (source: unknown) =>
  buildMatchDoc({ source, fileName: 'x.vsm', competitionId: 'c_test' });

describe('반올림 (docs/05 §0)', () => {
  it('0.5 는 0 에서 먼 쪽으로', () => {
    expect(r1(0.25)).toBe(0.3);
    expect(r1(-0.25)).toBe(-0.3);
    expect(r1(66.66666)).toBe(66.7);
  });
  it('분모 0 이면 null', () => {
    expect(pct(3, 0)).toBeNull();
    expect(pct(1, 3)).toBe(33.3);
  });
});

describe('parseVsm', () => {
  it('JSON 이 아니면 VsmParseError', () => {
    expect(() => parseVsm('not json')).toThrow(VsmParseError);
  });
  it('필수 구조가 없으면 VsmParseError', () => {
    expect(() => parseVsm({ startDate: '2026-01-01T00:00:00Z' })).toThrow(VsmParseError);
  });
  it('BOM 이 붙어도 읽는다', () => {
    expect(() => parseVsm('\uFEFF' + FIXTURE_TEXT)).not.toThrow();
  });
  it('version != 1 이면 UNKNOWN_VERSION 경고 후 계속', () => {
    const raw = fixture();
    raw.version = 2;
    const doc = build(raw);
    expect(doc.meta.warnings.map((w) => w.code)).toContain('UNKNOWN_VERSION');
    expect(doc.rallies).toHaveLength(176);
  });
  it('알 수 없는 키는 무시', () => {
    const raw = fixture();
    raw.somethingNew = { a: 1 };
    raw.scout.sets[0].events[0].exchange.plays[0].newField = 'x';
    expect(() => build(raw)).not.toThrow();
  });
});

describe('경고', () => {
  it('명단에 없는 선수 → UNKNOWN_PLAYER (팀·번호별 한 번), 등번호로 집계', () => {
    const raw = fixture();
    const plays = raw.scout.sets[0].events[0].exchange.plays;
    plays[0].player = '99';
    const doc = build(raw);
    const w = doc.meta.warnings.filter((x) => x.code === 'UNKNOWN_PLAYER');
    expect(w).toEqual([{ code: 'UNKNOWN_PLAYER', detail: { team: 'HYUN26', no: 99 } }]);
    const p99 = doc.stats.players.home.find((p) => p.shirtNumber === 99);
    expect(p99?.playerId).toBe('HYUN26:#99');
  });

  it('첫 플레이가 S 가 아닌 랠리 → RALLY_WITHOUT_SERVE, 사이드아웃/브레이크에서만 제외', () => {
    const base = build(fixture());
    const raw = fixture();
    raw.scout.sets[0].events[0].exchange.plays.shift();
    const doc = build(raw);
    expect(doc.meta.warnings).toContainEqual({ code: 'RALLY_WITHOUT_SERVE', detail: { n: 1 } });
    expect(doc.rallies[0]!.serveTeam).toBeNull();
    const n = (d: typeof doc) => d.stats.teams.home.sideout.n + d.stats.teams.home.break.n;
    expect(n(doc)).toBe(n(base) - 1);
    // 득점 원천(전체득점)은 그대로
    expect(doc.meta.summary.away.totalPoints).toBe(base.meta.summary.away.totalPoints);
  });
});

describe('경기 ID·결과', () => {
  it('KST 날짜 기준', () => {
    expect(kstDate('2026-10-09T06:30:00.000Z')).toBe('20261009');
    expect(kstDate('2026-10-09T16:00:00.000Z')).toBe('20261010');
    expect(makeMatchId('2026-10-09T06:30:00.000Z', 'HYUN26', 'TJ')).toBe('20261009-HYUN26-TJ');
  });
  it('3세트 선승이 없으면 incomplete', () => {
    expect(
      matchResult([
        [25, 20],
        [25, 20],
        [25, 20],
      ]).result,
    ).toBe('home');
    expect(
      matchResult([
        [20, 25],
        [25, 20],
        [20, 25],
        [25, 20],
        [10, 15],
      ]).result,
    ).toBe('away');
    expect(
      matchResult([
        [18, 25],
        [25, 16],
        [25, 23],
        [19, 25],
      ]),
    ).toEqual({
      setsWon: [2, 2],
      result: 'incomplete',
    });
  });
  it('픽스처 경기 ID 와 명단', () => {
    const doc = build(fixture());
    expect(doc.meta.id).toBe('20261009-HYUN26-TJ');
    const kim = doc.rosters.home.find((p) => p.shirtNumber === 6)!;
    // 코드 4(세터)지만 기록상 라이트 공격수 (docs/03 §2 메모) → 플레이 기록으로 OP
    expect(kim).toMatchObject({
      id: 'HYUN26:KMG-97',
      positionCode: 4,
      position: 'OP',
      positionBasis: 'plays',
    });
    expect(doc.rosters.home.find((p) => p.shirtNumber === 14)?.position).toBe('L');
  });
});

describe('보조 함수', () => {
  const play = (team: 'home' | 'away', skill: Play['skill']): Play =>
    ({ team, skill, effect: '!' }) as Play;

  it('possessions: 같은 팀 연속 터치를 묶는다', () => {
    const ps = [
      play('away', 'S'),
      play('home', 'R'),
      play('home', 'E'),
      play('home', 'A'),
      play('away', 'B'),
      play('away', 'D'),
    ];
    expect(possessions(ps).map((x) => x.map((p) => p.skill).join(''))).toEqual(['S', 'REA', 'BD']);
  });

  it('scoreState: 랠리 전 점수, 분석 팀 관점, 5세트 15점', () => {
    const r = (set: number, h: number, a: number) => ({ set, scoreBefore: [h, a] }) as Rally;
    expect(scoreState(r(1, 10, 8), 'home')).toBe('leading');
    expect(scoreState(r(1, 10, 8), 'away')).toBe('trailing');
    expect(scoreState(r(1, 8, 8), 'home')).toBe('tied');
    expect(scoreState(r(1, 20, 12), 'away')).toBe('after20');
    expect(scoreState(r(1, 24, 24), 'home')).toBe('deuce');
    expect(scoreState(r(5, 10, 3), 'home')).toBe('after20');
    expect(scoreState(r(5, 14, 14), 'home')).toBe('deuce');
  });

  it('예측 불가 지수: 고르면 100, 한 곳이면 0', () => {
    expect(unpredictability([1, 1, 1, 1, 1])).toBe(100);
    expect(unpredictability([7])).toBe(0);
    expect(unpredictability([])).toBeNull();
  });
});
