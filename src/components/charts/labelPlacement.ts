// 산점도 점 라벨 배치 (화면 좌표, 순수 함수). 라벨끼리, 라벨과 점이 겹치지 않는 자리를 고른다.
//   후보: 오른쪽 → 왼쪽 → 위 → 아래 → 대각선 4곳, 그다음 같은 방향으로 2배·3배 거리.
//   모두 겹치면 겹침이 가장 적은 자리. 붐비는 점부터 자리를 정한다.

export interface LabelBox {
  /** 점 중심 (px) */
  x: number;
  y: number;
  /** 라벨 크기 (px) */
  w: number;
  h: number;
}

export interface PlacedLabel {
  /** 라벨 상자 왼쪽 위 (px) */
  left: number;
  top: number;
}

interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
}

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) *
  Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

export function placeLabels(
  items: LabelBox[],
  opts: { radius: number; gap?: number; bounds: Rect },
): PlacedLabel[] {
  const { radius, bounds } = opts;
  const gap = opts.gap ?? 3;
  const d = radius + gap;
  // 점은 지름 + 여유만큼의 정사각형으로 본다
  const dots: Rect[] = items.map((p) => ({
    l: p.x - radius - 1,
    t: p.y - radius - 1,
    r: p.x + radius + 1,
    b: p.y + radius + 1,
  }));

  const candidates = (p: LabelBox): Rect[] => {
    const out: Rect[] = [];
    for (const k of [1, 2, 3]) {
      const e = d * k;
      const diag = e * 0.75;
      const spots: [number, number][] = [
        [p.x + e, p.y - p.h / 2], // 오른쪽
        [p.x - e - p.w, p.y - p.h / 2], // 왼쪽
        [p.x - p.w / 2, p.y - e - p.h], // 위
        [p.x - p.w / 2, p.y + e], // 아래
        [p.x + diag, p.y - diag - p.h], // 오른쪽 위
        [p.x + diag, p.y + diag], // 오른쪽 아래
        [p.x - diag - p.w, p.y - diag - p.h], // 왼쪽 위
        [p.x - diag - p.w, p.y + diag], // 왼쪽 아래
      ];
      for (const [l, t] of spots) out.push({ l, t, r: l + p.w, b: t + p.h });
    }
    return out;
  };

  // 붐비는 점(가까운 점이 많은 점)부터
  const near = items.map(
    (p, i) =>
      items.filter((q, j) => j !== i && Math.hypot(p.x - q.x, p.y - q.y) < (p.w + q.w) / 1.5)
        .length,
  );
  const order = items.map((_, i) => i).sort((a, b) => near[b]! - near[a]! || a - b);

  const placed: Rect[] = [];
  const out: PlacedLabel[] = new Array(items.length);
  for (const i of order) {
    const p = items[i]!;
    let best: { rect: Rect; score: number } | null = null;
    for (const r of candidates(p)) {
      // 그림 영역 밖으로 나간 만큼은 크게 벌점
      const outside =
        Math.max(0, bounds.l - r.l) +
        Math.max(0, r.r - bounds.r) +
        Math.max(0, bounds.t - r.t) +
        Math.max(0, r.b - bounds.b);
      let score = outside * 100;
      for (const q of placed) score += overlap(r, q);
      for (const q of dots) score += overlap(r, q);
      if (!best || score < best.score) best = { rect: r, score };
      if (score === 0) break;
    }
    placed.push(best!.rect);
    out[i] = { left: best!.rect.l, top: best!.rect.t };
  }
  return out;
}
