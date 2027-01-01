import type { SelectHTMLAttributes } from 'react';
import { cn } from './cn';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {}

export function Select({ className, children, ...props }: SelectProps) {
  return (
    <select
      {...props}
      className={cn(
        'h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-bg-surface px-3 text-sm text-text-primary transition-colors focus:border-[var(--border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 disabled:cursor-not-allowed disabled:opacity-55',
        className,
      )}
    >
      {children}
    </select>
  );
}
