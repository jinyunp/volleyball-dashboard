import { describe, expect, it } from 'vitest';
import { buildEchartsTheme, TOKEN_NAMES, type ThemeTokens } from '../../src/theme/echartsTheme';

describe('buildEchartsTheme', () => {
  const tokens = Object.fromEntries(TOKEN_NAMES.map((n) => [n, `c${n}`])) as ThemeTokens;
  const theme = buildEchartsTheme(tokens);

  it('범주 색 순서: 홈, 원정, cat-3, cat-4, cat-5 (세터 타깃 F·B·C·P·S)', () => {
    expect(theme.color).toEqual([
      'c--team-home',
      'c--team-away',
      'c--cat-3',
      'c--cat-4',
      'c--cat-5',
    ]);
  });

  it('축·격자·툴팁도 토큰에서', () => {
    expect(theme.valueAxis.splitLine.lineStyle.color).toBe('c--grid');
    expect(theme.categoryAxis.axisLine.lineStyle.color).toBe('c--axis');
    expect(theme.tooltip.backgroundColor).toBe('c--surface');
    expect(theme.textStyle.color).toBe('c--ink-2');
  });
});
