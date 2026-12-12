import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        'flex h-11 w-full rounded-xl border border-input bg-white/90 px-4 py-2 text-sm shadow-sm transition-all duration-200 placeholder:text-muted-foreground hover:border-emerald-300 focus-visible:border-emerald-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/15',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
