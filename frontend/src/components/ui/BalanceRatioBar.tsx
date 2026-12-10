import { cn } from '../../lib/cn';
import { formatPercent } from '../../utils/format';

type Segment = { label: string; value: number; color: string };

export function BalanceRatioBar({ segments }: { segments: Segment[] }) {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  return <div className="space-y-2.5">
    <div aria-hidden="true" className="bg-hatch-subtle relative flex h-2.5 gap-px overflow-hidden rounded-full bg-surface-strong">
      {total > 0 && segments.filter(segment => segment.value > 0).map(segment =>
        <span key={segment.label} className={cn('rounded-full', segment.color)} style={{ flex: segment.value }} />)}
      {[25, 50, 75].map(tick => <span key={tick} className="absolute inset-y-0 w-px bg-card/60" style={{ left: tick + '%' }} />)}
    </div>
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {segments.map(segment => <li className="flex items-center gap-1.5" key={segment.label}>
        <span className={cn('h-1.5 w-1.5 rounded-full', segment.color)} aria-hidden="true" />
        {segment.label}
        <span className="font-mono font-medium text-foreground">{total > 0 ? formatPercent(Math.max(0, segment.value) / total * 100, 1) : '—'}</span>
      </li>)}
    </ul>
  </div>;
}
