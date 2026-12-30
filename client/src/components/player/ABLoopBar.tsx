interface ABLoopBarProps {
  duration: number;
  pointA: number | null;
  pointB: number | null;
}

/** Renders the highlighted A-B loop segment and A/B handles on the player scrubber. */
export function ABLoopBar({ duration, pointA, pointB }: ABLoopBarProps) {
  if (duration <= 0 || pointA === null) {
    return null;
  }

  const clampPercent = (value: number) =>
    Math.min(100, Math.max(0, (value / duration) * 100));

  const aPercent = clampPercent(pointA);
  const bPercent = pointB !== null ? clampPercent(pointB) : aPercent;

  return (
    <>
      {pointB !== null && bPercent > aPercent && (
        <div
          className="pointer-events-none absolute inset-y-0 z-[1] rounded-full bg-accent-primary/45"
          style={{ left: `${aPercent}%`, width: `${bPercent - aPercent}%` }}
        />
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 z-[3] h-4 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-primary"
        style={{ left: `${aPercent}%` }}
      />
      {pointB !== null && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 z-[3] h-4 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-status-warning"
          style={{ left: `${bPercent}%` }}
        />
      )}
    </>
  );
}
