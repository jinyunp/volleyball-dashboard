import { describe, expect, it } from 'vitest';
import {
  COURT_W,
  JITTER,
  NET_Y,
  jitter,
  serveStartPoint,
  zonePoint,
  zoneRect,
  type Point,
} from '../../src/config/court';

describe('court 좌표', () => {
  it('자기 코트(아래): 4·3·2 가 네트 쪽, 왼→오', () => {
    const [z4, z3, z2] = [4, 3, 2].map((z) => zonePoint('near', z)!) as [Point, Point, Point];
    expect(z4.y).toBe(z3.y);
    expect(z4.x < z3.x && z3.x < z2.x).toBe(true);
    expect(z4.y > NET_Y && z4.y < zonePoint('near', 7)!.y).toBe(true);
    expect(zonePoint('near', 5)!.y).toBeGreaterThan(zonePoint('near', 7)!.y);
  });

  it('상대 코트(위)는 180° 돌려 그린다: 상대 4구역은 화면 오른쪽 네트 앞', () => {
    const f4 = zonePoint('far', 4)!;
    const f1 = zonePoint('far', 1)!;
    expect(f4.x).toBeGreaterThan(COURT_W / 2);
    expect(f4.y).toBeLessThan(NET_Y);
    expect(f4.y).toBeGreaterThan(f1.y); // 1구역은 엔드라인 쪽 (화면 위)
    expect(f1.x).toBeLessThan(COURT_W / 2);
  });

  it('세부구역 A = 네트 쪽 오른쪽 (자기 코트 기준)', () => {
    const c = zonePoint('near', 8)!;
    const a = zonePoint('near', 8, 'A')!;
    expect(a.x > c.x && a.y < c.y).toBe(true);
    const fc = zonePoint('far', 8)!;
    const fa = zonePoint('far', 8, 'A')!;
    expect(fa.x < fc.x && fa.y > fc.y).toBe(true);
  });

  it('구역 사각형은 겹치지 않고 코트를 채운다', () => {
    let area = 0;
    for (let z = 1; z <= 9; z++) {
      const r = zoneRect('near', z)!;
      area += r.w * r.h;
      expect(r.y).toBeGreaterThanOrEqual(NET_Y);
    }
    expect(area).toBe(COURT_W * COURT_W);
    expect(zonePoint('near', 0)).toBeNull();
  });

  it('서브 시작점은 엔드라인 밖', () => {
    expect(serveStartPoint('near', 1).y).toBeGreaterThan(NET_Y + COURT_W);
    expect(serveStartPoint('far', 1).y).toBeLessThan(NET_Y - COURT_W);
    expect(serveStartPoint('near', 5).x).toBeLessThan(serveStartPoint('near', 1).x);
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
