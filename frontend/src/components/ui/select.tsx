import * as React from 'react';
import { ChevronDown } from 'lucide-react';

import { cn } from '../../lib/cn';
import { lineFieldStyle } from './controlStyles';

export interface SelectOption {
  label: string;
  value: string | number;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options: SelectOption[];
  wrapperClassName?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, options, wrapperClassName, ...props }, ref) => {
    return (
      <div className={cn('relative min-w-0', wrapperClassName)}>
        <select
          ref={ref}
          className={cn(
            lineFieldStyle, 'appearance-none truncate pr-9',
            className
          )}
          {...props}
        >
          {options.map((option) => (
            <option key={String(option.value)} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
    );
  }
);
Select.displayName = 'Select';
