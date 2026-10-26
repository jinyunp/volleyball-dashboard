import { describe, expect, it } from 'vitest';
import { emptyProfile, inferPosition, positionFromPlays } from '../../src/config/positions';
import type { PlayProfile } from '../../src/engine/types';

const p = (x: Partial<PlayProfile>): PlayProfile => ({ ...emptyProfile(), ...x });

describe('inferPosition (코드 매핑 + 기록으로 보정)', () => {
  it('리베로 명단이 우선', () => {
    expect(inferPosition(p({ attacks: 30, left: 30 }), true, 1)).toEqual({
      position: 'L',
      basis: 'libero',
    });
  });
  it('기본은 코드 매핑', () => {
    expect(inferPosition(undefined, false, 4)).toEqual({ position: 'S', basis: 'code' });
    expect(inferPosition(p({ attacks: 3, quick: 3 }), false, 3)).toEqual({
      position: 'MB',
      basis: 'code',
    });
    // 기록이 애매하면 (리시브 10%, 레프트·라이트 비슷) 코드 그대로
    expect(
      inferPosition(p({ attacks: 20, receptions: 3, left: 10, right: 9, digs: 7 }), false, 2),
    ).toEqual({ position: 'OP', basis: 'code' });
  });
  it('기록과 코드가 같으면 basis = code', () => {
    expect(inferPosition(p({ sets: 44, digs: 6 }), false, 4)).toEqual({
      position: 'S',
      basis: 'code',
    });
  });
  it('기록이 분명히 다르면 보정 (코드 S 인데 라이트 공격수 → OP)', () => {
    expect(inferPosition(p({ sets: 2, attacks: 17, right: 16, digs: 9 }), false, 4)).toEqual({
      position: 'OP',
      basis: 'plays',
    });
  });
  it('세트 9 · 속공 6/7 인 미들은 터치가 적어 코드(MB) 유지', () => {
    expect(inferPosition(p({ sets: 9, attacks: 7, quick: 6, digs: 1 }), false, 3)).toEqual({
      position: 'MB',
      basis: 'code',
    });
  });
});

describe('positionFromPlays (엄격 기준)', () => {
  it('S / MB / OP / OH / 애매', () => {
    expect(positionFromPlays(p({ sets: 30, attacks: 2, digs: 8 }))).toBe('S');
    expect(positionFromPlays(p({ attacks: 20, quick: 14, middle: 14, digs: 6 }))).toBe('MB');
    expect(positionFromPlays(p({ attacks: 20, right: 15, left: 3, digs: 6 }))).toBe('OP');
    expect(positionFromPlays(p({ attacks: 20, receptions: 15, left: 14, right: 3 }))).toBe('OH');
    expect(positionFromPlays(p({ attacks: 20, receptions: 3, left: 10, right: 9 }))).toBeNull();
    expect(positionFromPlays(p({ receptions: 20, digs: 10 }))).toBeNull();
  });
});
