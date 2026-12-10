import { cn } from '../../lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('motion-safe:animate-pulse max-w-full rounded-xl bg-surface-strong', className)} />;
}
