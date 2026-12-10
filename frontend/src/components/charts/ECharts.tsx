import { useEffect, useRef } from 'react';
import { init, use, type EChartsType } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { LabelLayout } from 'echarts/features';

use([SVGRenderer, LabelLayout]);

const chartFont = '"Plus Jakarta Sans Variable", system-ui, "PingFang SC", sans-serif';
const tokenPaint = /^hsl\(var\((--[\w-]+)\)(?:\s*\/\s*([.\d]+))?\)$/;

function chartFill(color: string, from: number, to: number) {
  return { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [
    { offset: 0, color: color.replace(/\)$/, ` / ${from})`) },
    { offset: 1, color: color.replace(/\)$/, ` / ${to})`) },
  ] };
}

function resolvePaint(value: unknown, read: (token: string) => string): unknown {
  if (typeof value === 'string') {
    const match = tokenPaint.exec(value);
    if (match) {
      const channels = read(match[1]).trim().split(/\s+/).join(',');
      if (channels) return match[2] ? `hsla(${channels},${match[2]})` : `hsl(${channels})`;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(item => resolvePaint(item, read));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolvePaint(item, read)]));
  }
  return value;
}

// Resolve CSS paint for color interpolation and tooltip backgrounds as well as SVG text.
// One instance owns draw, resize and disposal; the surrounding ChartFrame keeps data independent.
export function ECharts({ option, style }: { option: Record<string, unknown>; style: { height: number }; notMerge?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<EChartsType | null>(null);

  useEffect(() => {
    if (!host.current) return;
    const chart = init(host.current, undefined, { renderer: 'svg' });
    instance.current = chart;
    let frame = 0;
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => chart.resize());
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    if (observer) observer.observe(host.current);
    else window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      instance.current = null;
      chart.dispose();
    };
  }, []);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const tooltip = option.tooltip as Record<string, unknown> | undefined;
    const composedTrend = Array.isArray(option.series) && option.series.some(series => series.stack === 'balance-sheet');
    const series = Array.isArray(option.series) ? option.series.map(series => {
      if (series.type === 'sankey') return {
        ...series,
        itemStyle: { borderRadius: 4, ...series.itemStyle },
        lineStyle: { ...series.lineStyle, color: 'gradient', curveness: .52, opacity: .27 },
      };
      const color = series.itemStyle?.color;
      if (typeof color !== 'string' || !tokenPaint.test(color)) return series;
      if (series.type === 'bar') return { ...series, itemStyle: { ...series.itemStyle, color: chartFill(color, .98, .61) } };
      if (composedTrend && series.type === 'line' && color === 'hsl(var(--primary))') {
        return { ...series, areaStyle: { color: chartFill(color, .12, .01), opacity: 1 } };
      }
      return series;
    }) : option.series;
    const draw = (notMerge: boolean) => {
      const theme = getComputedStyle(host.current ?? document.documentElement);
      const legend = option.legend as Record<string, unknown> | undefined;
      const inlineLegend = legend?.selectedMode === false && theme.getPropertyValue('--chart-inline-legend').trim() === '1';
      const paints = new Map<string, string>();
      const read = (token: string) => {
        if (!paints.has(token)) paints.set(token, theme.getPropertyValue(token));
        return paints.get(token) ?? '';
      };
      instance.current?.setOption(resolvePaint({
        ...option,
        series,
        legend: inlineLegend ? { ...legend, show: false } : option.legend,
        grid: inlineLegend ? { ...(option.grid as Record<string, unknown>), top: 12 } : option.grid,
        textStyle: { fontFamily: chartFont },
        tooltip: tooltip && {
          confine: true, backgroundColor: 'hsl(var(--popover))', borderColor: 'hsl(var(--border))',
          borderWidth: 1, borderRadius: 12, padding: [9, 12],
          textStyle: { fontFamily: chartFont, color: 'hsl(var(--popover-foreground))', fontSize: 12 },
          ...tooltip,
          extraCssText: `box-shadow:var(--shadow-elevated);font-variant-numeric:tabular-nums;${tooltip.extraCssText ?? ''}`,
        },
        animation: motion.matches, animationDuration: 240, animationDurationUpdate: 140,
      }, read) as Record<string, unknown>, { notMerge });
    };
    const refresh = () => draw(false);
    draw(true);
    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    motion.addEventListener('change', refresh);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', refresh);
    };
  }, [option]);
  return <div ref={host} style={{ height: `var(--chart-height, ${style.height}px)` }} className="w-full" aria-hidden="true" />;
}
