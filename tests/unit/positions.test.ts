import { describe, expect, it } from 'vitest';
import { emptyProfile, inferPosition } from '../../src/config/positions';
import type { PlayProfile } from '../../src/engine/types';

const p = (x: Partial<PlayProfile>): PlayProfile => ({ ...emptyProfile(), ...x });

describe('inferPosition (플레이 기록으로 포지션 판별)', () => {
  it('리베로 명단이 우선', () => {
    expect(inferPosition(p({ attacks: 30, left: 30 }), true, 1)).toEqual({
      position: 'L',
      basis: 'libero',
    });
  });
  it('기록이 부족하면 코드 매핑', () => {
    expect(inferPosition(p({ attacks: 3, quick: 3 }), false, 3)).toEqual({
      position: 'MB',
      basis: 'code',
    });
    expect(inferPosition(undefined, false, 4)).toEqual({ position: 'S', basis: 'code' });
  });
  it('세터: 세트 비중이 크고 공격보다 훨씬 많다', () => {
    expect(inferPosition(p({ sets: 44, digs: 6 }), false, 4).position).toBe('S');
    // 세트 9 · 속공 6/7 인 미들 → 세터가 아니라 MB
    expect(inferPosition(p({ sets: 9, attacks: 7, quick: 6, digs: 1 }), false, 3).position).toBe(
      'MB',
    );
  });
  it('리시브하는 공격수 = OH, 라이트에서 공격 = OP (코드가 달라도)', () => {
    expect(
      inferPosition(p({ attacks: 24, receptions: 18, left: 19, digs: 5 }), false, 1).position,
    ).toBe('OH');
    expect(inferPosition(p({ sets: 2, attacks: 17, right: 16, digs: 9 }), false, 4)).toEqual({
      position: 'OP',
      basis: 'plays',
    });
  });
  it('공격 없이 리시브·디그만 하는 선수 = 수비 전문(L)', () => {
    expect(inferPosition(p({ receptions: 20, digs: 10 }), false, 1).position).toBe('L');
  });
});
