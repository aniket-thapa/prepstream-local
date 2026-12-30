import { formatDurationShort, formatSpeed } from '../../utils/format';

interface RemainingTimeBadgeProps {
  remainingSec: number;
  preferredSpeed: number;
}

export function RemainingTimeBadge({
  remainingSec,
  preferredSpeed,
}: RemainingTimeBadgeProps) {
  const safeSpeed = preferredSpeed > 0 ? preferredSpeed : 1;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11px] text-text-secondary">
      <span className="font-mono tabular-nums">
        {formatDurationShort(remainingSec)} left at 1x
      </span>
      <span className="text-border-subtle" aria-hidden="true">
        |
      </span>
      <span className="font-mono tabular-nums">
        {formatDurationShort(remainingSec / 2)} at 2x
      </span>
      <span
        className="inline-flex items-center gap-1 rounded-full border border-accent-primary/30 bg-accent-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-accent-primary"
        title={`Remaining at playlist speed ${formatSpeed(safeSpeed)}`}
      >
        {formatSpeed(safeSpeed)} · {formatDurationShort(remainingSec / safeSpeed)}
      </span>
    </div>
  );
}
