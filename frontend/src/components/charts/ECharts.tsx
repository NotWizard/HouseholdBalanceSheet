import { useEffect, useRef } from 'react';
import { init, use, type EChartsType } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { LabelLayout } from 'echarts/features';

use([SVGRenderer, LabelLayout]);

// SVG text/lines inherit live theme variables. A single instance owns draw,
// resize and disposal; the surrounding ChartFrame keeps data independent.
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
    const draw = () => instance.current?.setOption({
      ...option, animation: motion.matches, animationDuration: 180, animationDurationUpdate: 120,
    }, { notMerge: true });
    draw();
    motion.addEventListener('change', draw);
    return () => motion.removeEventListener('change', draw);
  }, [option]);
  return <div ref={host} style={style} className="w-full" aria-hidden="true" />;
}
