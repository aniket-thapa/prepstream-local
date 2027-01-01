import type { InputHTMLAttributes } from 'react';
import { cn } from './cn';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {}

export function Input({ className, ...props }: InputProps) {
  return (
    <input
      {...props}
      className={cn(
        'h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-[var(--border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 disabled:cursor-not-allowed disabled:opacity-55',
        className,
      )}
    />
  );
}
