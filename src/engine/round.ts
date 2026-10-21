// 반올림 규칙 (docs/05 §0)

/** 소수 1자리 반올림 (0.5 는 0 에서 먼 쪽으로) */
export function r1(x: number): number {
  return (Math.sign(x) * Math.round(Math.abs(x) * 10)) / 10;
}

/** n ÷ d 를 % 로, 소수 1자리. 분모 0 이면 null */
export function pct(n: number, d: number): number | null {
  return d ? r1((n / d) * 100) : null;
}
