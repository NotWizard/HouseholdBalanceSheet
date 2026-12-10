import { motion, useReducedMotion } from 'motion/react';
import { useId } from 'react';
import { formatPercent } from '../../utils/format';

const arc = 'M 15 79 A 65 65 0 0 1 145 79';

export function SavingsGauge({ rate, label }: { rate: string | null | undefined; label: string }) {
  const reducedMotion = useReducedMotion();
  const hatch = useId();
  const value = rate == null ? null : Number(rate);
  const fill = value == null ? 0 : Math.min(Math.abs(value), 100) / 100;
  const color = value == null ? 'muted-foreground' : value < 0 ? 'negative' : value < 15 ? 'warning' : 'positive';
  return <div className="relative mx-auto w-full max-w-[10.25rem]">
    <svg aria-hidden="true" viewBox="0 0 160 88" className="block w-full">
      <defs><pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path d="M0 0V5" stroke="hsl(var(--hatch-ink) / .42)" strokeWidth="1.4" />
      </pattern></defs>
      <g fill="none" strokeWidth="7" strokeLinecap="round">
        <path d={arc} stroke="hsl(var(--surface-strong))" />
        <path d={arc} stroke={`url(#${hatch})`} />
        {fill > 0 && (reducedMotion
          ? <path d={arc} pathLength={1} strokeDasharray={`${fill} 1`} stroke={`hsl(var(--${color}))`} />
          : <motion.path d={arc} stroke={`hsl(var(--${color}))`} initial={{ pathLength: 0 }} animate={{ pathLength: fill }}
            transition={{ duration: .45, ease: 'easeOut' }} />)}
      </g>
    </svg>
    <div className="absolute inset-x-0 bottom-1 text-center">
      <span className="block font-mono text-lg font-semibold leading-tight tabular-nums">
        {value == null ? '—' : formatPercent(value, 1)}
      </span>
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
    </div>
  </div>;
}
