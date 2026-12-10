import * as React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { cn } from '../../lib/cn';

export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        // 设计图风格：圆角 2xl + 极浅边线 + 柔和投影 + 纯白底
        'min-w-0 rounded-2xl border border-border/70 bg-card text-card-foreground shadow-card',
        className
      )}
      {...props}
    />
  )
);
Card.displayName = 'Card';

export const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col space-y-1.5 p-5 md:p-6', className)} {...props} />
  )
);
CardHeader.displayName = 'CardHeader';

export const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3
      ref={ref}
      className={cn('text-base font-bold leading-snug tracking-tight text-foreground', className)}
      {...props}
    />
  )
);
CardTitle.displayName = 'CardTitle';

export const CardDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
  )
);
CardDescription.displayName = 'CardDescription';

export const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('p-5 md:p-6 [&:not(:first-child)]:pt-0', className)} {...props} />
  )
);
CardContent.displayName = 'CardContent';

export function CardActionLink({ to, label }: { to: string; label: string }) {
  return <Link to={to} aria-label={label} title={label}
    className="ledger-control grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border/70 bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground">
    <ArrowUpRight size={16} strokeWidth={1.85} aria-hidden="true" />
  </Link>;
}
