import { describe, expect, it } from 'vitest';
import {
  COURT_W,
  JITTER,
  NET_Y,
  OWN_COURT,
  jitter,
  serveStartPoint,
  zonePoint,
  zoneRect,
  type Point,
} from '../../src/config/court';

// 자기 코트가 위(OWN_COURT = 'top')면 서브·공격이 위 → 아래. 'bottom' 이어도 같은 관계가 성립하도록 부호로 비교
const own = OWN_COURT === 'top' ? -1 : 1; // 자기 코트 쪽 y 방향 (위 = 작은 y)

describe('court 좌표', () => {
  it('설정: 자기 코트가 화면 위 (서브·공격이 위에서 아래로)', () => {
    expect(OWN_COURT).toBe('top');
    expect(zonePoint('near', 8)!.y).toBeLessThan(NET_Y);
    expect(zonePoint('far', 8)!.y).toBeGreaterThan(NET_Y);
    expect(serveStartPoint('near', 1).y).toBeLessThan(NET_Y - COURT_W);
  });

  it('자기 코트: 4·3·2 가 네트 쪽 한 줄, 7 은 그보다 엔드라인 쪽', () => {
    const [z4, z3, z2] = [4, 3, 2].map((z) => zonePoint('near', z)!) as [Point, Point, Point];
    expect(z4.y).toBe(z3.y);
    expect(z3.y).toBe(z2.y);
    expect(Math.sign(z4.y - NET_Y)).toBe(own);
    expect(Math.abs(zonePoint('near', 7)!.y - NET_Y)).toBeGreaterThan(Math.abs(z4.y - NET_Y));
    // 4 와 2 는 반대편 사이드
    expect(Math.sign(z4.x - COURT_W / 2)).toBe(-Math.sign(z2.x - COURT_W / 2));
  });

  it('상대 코트는 자기 코트를 네트 기준 180° 돌린 위치 (상대 4구역 ↔ 우리 2구역 쪽)', () => {
    const f4 = zonePoint('far', 4)!;
    const n2 = zonePoint('near', 2)!;
    expect(Math.sign(f4.x - COURT_W / 2)).toBe(Math.sign(n2.x - COURT_W / 2));
    expect(Math.abs(f4.y - NET_Y)).toBeCloseTo(Math.abs(n2.y - NET_Y));
  });

  it('세부구역: 아래 팀 A 우하·B 우상·C 좌상·D 좌하 / 위 팀 A 좌상·B 좌하·C 우하·D 우상', () => {
    const dir = (half: 'near' | 'far', s: 'A' | 'B' | 'C' | 'D') => {
      const c = zonePoint(half, 8)!;
      const p = zonePoint(half, 8, s)!;
      return `${p.y > c.y ? '하' : '상'}${p.x > c.x ? '우' : '좌'}`;
    };
    const below = zonePoint('near', 8)!.y > NET_Y ? 'near' : 'far';
    const above = below === 'near' ? 'far' : 'near';
    expect((['A', 'B', 'C', 'D'] as const).map((s) => dir(below, s))).toEqual([
      '하우',
      '상우',
      '상좌',
      '하좌',
    ]);
    expect((['A', 'B', 'C', 'D'] as const).map((s) => dir(above, s))).toEqual([
      '상좌',
      '하좌',
      '하우',
      '상우',
    ]);
  });

  it('구역 사각형은 겹치지 않고 한쪽 코트를 채운다', () => {
    let area = 0;
    for (let z = 1; z <= 9; z++) {
      const r = zoneRect('near', z)!;
      area += r.w * r.h;
      expect(Math.sign(r.y + r.h / 2 - NET_Y)).toBe(own);
    }
    expect(area).toBe(COURT_W * COURT_W);
    expect(zonePoint('near', 0)).toBeNull();
  });

  it('서브 시작점은 자기 코트 엔드라인 밖', () => {
    expect(Math.abs(serveStartPoint('near', 1).y - NET_Y)).toBeGreaterThan(COURT_W);
    expect(Math.abs(serveStartPoint('far', 1).y - NET_Y)).toBeGreaterThan(COURT_W);
    expect(Math.sign(serveStartPoint('near', 6).y - NET_Y)).toBe(own);
  });

  it('흩뿌림은 결정적이고 범위 안', () => {
    for (let i = 0; i < 200; i++) {
      const a = jitter(i);
      expect(jitter(i)).toEqual(a);
      expect(Math.abs(a.x)).toBeLessThanOrEqual(JITTER);
      expect(Math.abs(a.y)).toBeLessThanOrEqual(JITTER);
    }
    expect(jitter(1)).not.toEqual(jitter(2));
  });
});

describe('리시브 그림 방향', () => {
  it('리시브하는 팀은 아래(서브 맵의 낙하 코트 자리)에 그린다', async () => {
    const { RECEPTION_HALF } = await import('../../src/config/court');
    // 서브 맵의 낙하 코트 = far, 리시브 그림도 far → 같은 구역이 같은 자리
    expect(RECEPTION_HALF).toBe('far');
    expect(zonePoint(RECEPTION_HALF, 5)!.y).toBeGreaterThan(NET_Y);
    expect(zonePoint(RECEPTION_HALF, 5)).toEqual(zonePoint('far', 5));
  });
});
