// 산점도 라벨 배치: 라벨끼리, 라벨과 점이 겹치지 않는다
import { describe, expect, it } from 'vitest';
import { placeLabels, type LabelBox } from '../../src/components/charts/labelPlacement';

const bounds = { l: 0, t: 0, r: 400, b: 300 };
const R = 5;

const rectOf = (p: LabelBox, q: { left: number; top: number }) => ({
  l: q.left,
  t: q.top,
  r: q.left + p.w,
  b: q.top + p.h,
});
const hit = (
  a: { l: number; t: number; r: number; b: number },
  b: { l: number; t: number; r: number; b: number },
) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

function expectNoOverlap(items: LabelBox[]) {
  const pos = placeLabels(items, { radius: R, bounds });
  const rects = items.map((p, i) => rectOf(p, pos[i]!));
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) expect(hit(rects[i]!, rects[j]!)).toBe(false);
    for (const p of items)
      expect(hit(rects[i]!, { l: p.x - R, t: p.y - R, r: p.x + R, b: p.y + R })).toBe(false);
  }
  return pos;
}

describe('placeLabels', () => {
  it('혼자 있는 점: 오른쪽', () => {
    const [q] = expectNoOverlap([{ x: 100, y: 100, w: 21, h: 14 }]);
    expect(q!.left).toBeGreaterThan(100);
  });

  it('붙어 있는 점들 (대회 탭 OK·SAM·KB·WOO 묶음): 겹치지 않는다', () => {
    expectNoOverlap([
      { x: 316.9, y: 170.7, w: 23, h: 14 },
      { x: 308.2, y: 152.9, w: 16, h: 14 },
      { x: 308.2, y: 169.1, w: 16, h: 14 },
      { x: 324.2, y: 161.8, w: 23, h: 14 },
      { x: 340.3, y: 119.7, w: 23, h: 14 },
      { x: 369.4, y: 117.3, w: 23, h: 14 },
    ]);
  });

  it('오른쪽 끝 점: 그림 영역 안 (왼쪽으로)', () => {
    const [q] = expectNoOverlap([{ x: 395, y: 150, w: 23, h: 14 }]);
    expect(q!.left + 23).toBeLessThanOrEqual(400);
  });
});
