import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';
import { ThemeQuickToggle } from './ThemeQuickToggle';

type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  /** 右侧操作区，例如刷新、导出按钮 */
  actions?: ReactNode;
  className?: string;
};

export function PageHeader({
  title,
  description,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 md:mb-7',
        className
      )}
    >
      <div className="min-w-0 space-y-1.5">
        <h1 className="text-2xl font-bold leading-tight tracking-[-0.025em] text-foreground md:text-[1.75rem]">
          {title}
        </h1>
        {description ? (
          <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className={cn('min-w-0 max-w-full flex-wrap items-center gap-2.5', actions ? 'flex' : 'hidden md:flex')}>
        <ThemeQuickToggle className="hidden md:inline-flex" />
        {actions}
      </div>
    </header>
  );
}
