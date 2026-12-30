import type { LucideIcon } from 'lucide-react';

interface PlaceholderPageProps {
  title: string;
  description: string;
  phase: string;
  icon: LucideIcon;
}

export function PlaceholderPage({ title, description, phase, icon: Icon }: PlaceholderPageProps) {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight text-text-primary">{title}</h1>
      <div className="mt-6 rounded-xl border border-border-subtle bg-bg-surface p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-bg-elevated text-accent-primary">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-text-primary">{title} is not built yet</h2>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-text-secondary">{description}</p>
        <span className="mt-4 inline-flex items-center rounded-full border border-border-subtle bg-bg-elevated px-2.5 py-1 font-mono text-[11px] text-text-muted">
          {phase}
        </span>
      </div>
    </div>
  );
}
