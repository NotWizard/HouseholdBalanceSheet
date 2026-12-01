import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../../lib/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-accent text-accent-foreground border-accent-foreground/15',
        secondary: 'bg-secondary text-secondary-foreground border-border/70',
        success: 'bg-positive-tint text-positive border-positive/30',
        warning: 'bg-warning-tint text-warning border-warning/30',
        danger: 'bg-negative-tint text-negative border-negative/30',
        outline: 'bg-transparent text-foreground border-border/70',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
