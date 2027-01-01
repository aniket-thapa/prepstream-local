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
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-[11px] tabular-nums text-text-secondary">
      <span>{formatDurationShort(remainingSec)} left at 1x</span>
      <span className="text-text-muted" aria-hidden="true">
        ·
      </span>
      <span>{formatDurationShort(remainingSec / 2)} at 2x</span>
      <span className="text-text-muted" aria-hidden="true">
        ·
      </span>
      <span title={`Remaining at playlist speed ${formatSpeed(safeSpeed)}`}>
        {formatSpeed(safeSpeed)} · {formatDurationShort(remainingSec / safeSpeed)}
      </span>
    </div>
  );
}
