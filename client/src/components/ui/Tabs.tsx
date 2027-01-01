import type { ReactNode } from 'react';
import { cn } from './cn';

export interface TabItem<T extends string = string> {
  value: T;
  label: ReactNode;
  count?: number;
}

interface TabsProps<T extends string> {
  tabs: Array<TabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel = 'Tabs',
  className,
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex items-center gap-5 overflow-x-auto border-b border-[var(--border-subtle)]',
        className,
      )}
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn(
              '-mb-px inline-flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary',
              active
                ? 'border-accent-primary font-medium text-text-primary'
                : 'border-transparent text-text-secondary hover:text-text-primary',
            )}
          >
            {tab.label}
            {typeof tab.count === 'number' && (
              <span className="font-mono text-[11px] tabular-nums text-text-muted">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
