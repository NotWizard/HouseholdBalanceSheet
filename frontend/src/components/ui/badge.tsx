import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../../lib/cn';

const badgeVariants = cva(
  'inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      variant: {
        default: 'bg-accent text-accent-foreground border-accent-foreground/15',
        secondary: 'bg-secondary text-secondary-foreground border-border/70',
        success: 'bg-positive-tint text-positive border-positive/15',
        warning: 'bg-warning-tint text-warning border-warning/20',
        danger: 'bg-negative-tint text-negative border-negative/15',
        outline: 'bg-card text-foreground border-border/70',
        subtle: 'bg-surface-subtle text-muted-foreground border-border/65',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

function Badge({ className, variant, dot, children, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props}>
    {dot && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />}
    {children}
  </div>;
}

export { Badge, badgeVariants };
