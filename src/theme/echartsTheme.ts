// ECharts 테마: CSS 변수(tokens.css)에서 색을 읽어 만든다 (docs/06 §3). 테마가 바뀌면 다시 만든다.
import { useMemo } from 'react';
import { useThemeStore } from './theme';

export const TOKEN_NAMES = [
  '--page',
  '--surface',
  '--ink',
  '--ink-2',
  '--muted',
  '--grid',
  '--axis',
  '--border',
  '--team-home',
  '--team-away',
  '--cat-3',
  '--cat-4',
  '--cat-5',
  '--good',
  '--warn',
  '--serious',
  '--critical',
  '--neutral',
] as const;

export type TokenName = (typeof TOKEN_NAMES)[number];
export type ThemeTokens = Record<TokenName, string>;

/** 현재 <html data-theme> 기준 토큰 값 */
export function readTokens(el: Element = document.documentElement): ThemeTokens {
  const cs = getComputedStyle(el);
  return Object.fromEntries(
    TOKEN_NAMES.map((n) => [n, cs.getPropertyValue(n).trim()]),
  ) as ThemeTokens;
}

/** 범주 순서 고정: 홈 파랑, 원정 주황, 청록, 노랑, 분홍 (세터 타깃 F·B·C·P·S 와 같은 순서) */
export const categoryColors = (c: ThemeTokens): string[] => [
  c['--team-home'],
  c['--team-away'],
  c['--cat-3'],
  c['--cat-4'],
  c['--cat-5'],
];

export function buildEchartsTheme(c: ThemeTokens) {
  const axis = {
    axisLine: { show: true, lineStyle: { color: c['--axis'] } },
    axisTick: { show: false },
    axisLabel: { color: c['--muted'] },
    splitLine: { show: true, lineStyle: { color: c['--grid'] } },
    nameTextStyle: { color: c['--muted'] },
  };
  return {
    color: categoryColors(c),
    backgroundColor: 'transparent',
    textStyle: { color: c['--ink-2'], fontFamily: 'inherit' },
    title: { textStyle: { color: c['--ink'] }, subtextStyle: { color: c['--muted'] } },
    legend: { itemGap: 16, textStyle: { color: c['--ink-2'] } },
    tooltip: {
      backgroundColor: c['--surface'],
      borderColor: c['--border'],
      textStyle: { color: c['--ink'] },
      extraCssText: 'box-shadow: none;',
    },
    categoryAxis: { ...axis, splitLine: { show: false } },
    valueAxis: { ...axis, axisLine: { show: false } },
    timeAxis: axis,
    line: { symbolSize: 5, lineStyle: { width: 2 } },
    bar: { itemStyle: { borderRadius: 2 } },
    markArea: { itemStyle: { color: c['--grid'] } },
    sankey: { label: { color: c['--ink'] } },
  };
}

export type EchartsTheme = ReturnType<typeof buildEchartsTheme>;

/** 라이트/다크 전환 시 새 테마 객체 (data-theme 이 바뀐 뒤 토큰을 다시 읽는다) */
export function useEchartsTheme(): EchartsTheme {
  const theme = useThemeStore((s) => s.theme);
  // theme 은 의존성 표시용: 바뀌면 CSS 변수를 다시 읽는다
  return useMemo(() => {
    void theme;
    return buildEchartsTheme(readTokens());
  }, [theme]);
}
