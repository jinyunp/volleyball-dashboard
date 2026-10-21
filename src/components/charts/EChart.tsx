// ECharts 래퍼 (SVG 렌더러). 테마가 바뀌면 setTheme 으로 다시 그린다. 크기 변화는 ResizeObserver.
// 차트 호버(C-5)는 option.tooltip 에 값 + 시도 수를 넣는다 (format.ts 의 ratioTip).
import { useEffect, useRef } from 'react';
import { BarChart, HeatmapChart, LineChart, SankeyChart, ScatterChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { useEchartsTheme } from '../../theme/echartsTheme';

echarts.use([
  BarChart,
  LineChart,
  ScatterChart,
  HeatmapChart,
  SankeyChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  VisualMapComponent,
  SVGRenderer,
]);

export type EChartOption = echarts.EChartsCoreOption;

export interface EChartProps {
  option: EChartOption;
  /** 차트 설명 (스크린리더) */
  label: string;
  height?: number;
}

export function EChart({ option, label, height = 260 }: EChartProps) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const theme = useEchartsTheme();

  // 테마가 바뀌면 새 테마로 차트를 다시 만든다 (setTheme 은 팔레트·축 색이 반영되지 않았다)
  useEffect(() => {
    if (!el.current) return;
    const c = echarts.init(el.current, theme, { renderer: 'svg' });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      c.dispose();
      chart.current = null;
    };
  }, [theme]);

  // 위 effect 다음에 실행되므로 다시 만든 차트에도 옵션이 들어간다
  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true });
  }, [option, theme]);

  return <div ref={el} role="img" aria-label={label} style={{ width: '100%', height }} />;
}
