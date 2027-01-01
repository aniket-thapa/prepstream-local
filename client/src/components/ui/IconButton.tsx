import type { ButtonHTMLAttributes, Ref } from 'react';
import { cn } from './cn';

export type IconButtonSize = 'sm' | 'md';
export type IconButtonVariant = 'ghost' | 'secondary' | 'danger';

const SIZE_CLASSES: Record<IconButtonSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
};

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  ghost: 'text-text-secondary hover:bg-bg-hover hover:text-text-primary',
  secondary:
    'border border-[var(--border-subtle)] bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary',
  danger: 'text-status-danger hover:bg-status-danger/10',
};

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: IconButtonSize;
  variant?: IconButtonVariant;
  ref?: Ref<HTMLButtonElement>;
  'aria-label': string;
}

export function IconButton({
  size = 'md',
  variant = 'ghost',
  className,
  children,
  ref,
  ...props
}: IconButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      {...props}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary disabled:cursor-not-allowed disabled:opacity-55',
        SIZE_CLASSES[size],
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}
