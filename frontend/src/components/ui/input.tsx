import * as React from 'react';

import { cn } from '../../lib/cn';
import { lineFieldStyle } from './controlStyles';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        lineFieldStyle,
        'file:mr-3 file:rounded-md file:border-0 file:bg-surface-strong file:px-2 file:text-xs file:font-semibold file:text-foreground',
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = 'Input';

export { Input };
