import type { HTMLAttributes } from 'react';
import { cn } from './cn';

interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {}

export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      {...props}
      className={cn('animate-pulse rounded-lg bg-bg-elevated', className)}
    />
  );
}
