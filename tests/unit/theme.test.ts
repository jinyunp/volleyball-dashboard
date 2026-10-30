import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolveTheme } from '../../src/theme/theme';

describe('resolveTheme', () => {
  it('저장값이 OS 설정보다 우선', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('저장값이 없거나 잘못되면 OS 설정', () => {
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme(null, false)).toBe('light');
    expect(resolveTheme('blue', true)).toBe('dark');
  });
});

describe('tokens.css', () => {
  const css = readFileSync('src/theme/tokens.css', 'utf8');
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return css.slice(start, css.indexOf('}', start));
  };
  const names = (s: string) => [...s.matchAll(/(--[\w-]+):/g)].map((m) => m[1]).sort();

  it('라이트·다크가 같은 토큰을 모두 정의한다', () => {
    const light = names(block(":root[data-theme='light']"));
    const dark = names(block(":root[data-theme='dark']"));
    // 기본 18 + 전술 시뮬레이션 코트 5 (--sim-*)
    expect(light.length).toBe(23);
    expect(dark).toEqual(light);
  });
});
