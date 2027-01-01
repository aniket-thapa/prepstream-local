import { useAnalytics } from '../api/hooks';
import { formatDurationShort } from '../utils/format';

const HEATMAP_COLORS = [
  'var(--bg-hover)',
  'rgba(16, 185, 129, 0.28)',
  'rgba(16, 185, 129, 0.48)',
  'rgba(16, 185, 129, 0.72)',
  'var(--status-complete)',
];

function formatHeatmapDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function AnalyticsPage() {
  const analyticsQuery = useAnalytics();
  const data = analyticsQuery.data;

  if (analyticsQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl">
        <div className="h-6 w-40 animate-pulse rounded bg-bg-elevated" />
        <div className="mt-5 grid grid-cols-2 gap-4 border-y border-[var(--border-subtle)] py-5 md:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="space-y-2">
              <div className="h-3 w-20 animate-pulse rounded bg-bg-elevated" />
              <div className="h-7 w-24 animate-pulse rounded bg-bg-elevated" />
              <div className="h-3 w-28 animate-pulse rounded bg-bg-elevated" />
            </div>
          ))}
        </div>
        <div className="mt-8 h-40 animate-pulse rounded-lg bg-bg-surface" />
      </div>
    );
  }

  if (analyticsQuery.isError || !data) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
        {analyticsQuery.error instanceof Error
          ? analyticsQuery.error.message
          : 'Unable to load study analytics.'}
      </div>
    );
  }

  const goalSecs = data.dailyGoalMins * 60;
  const remainingToday = Math.max(0, goalSecs - data.todayStudySec);

  return (
    <div className="mx-auto max-w-5xl">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.015em] text-text-primary">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Study consistency, streaks, and subject balance for your profile.
          </p>
        </div>
        <p className="text-xs text-text-secondary">
          <span className="font-mono tabular-nums text-text-primary">
            {data.totalCompletedVideos}
          </span>{' '}
          lectures completed
        </p>
      </header>

      <section
        aria-label="Study summary"
        className="mt-5 grid grid-cols-2 border-y border-[var(--border-subtle)] md:grid-cols-4"
      >
        <div className="py-4 md:pr-5">
          <p className="text-xs text-text-secondary">Today</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-text-primary">
            {formatDurationShort(data.todayStudySec)}
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">
            <span className="font-mono tabular-nums">{data.todayGoalPercent}%</span> of{' '}
            <span className="font-mono tabular-nums">{formatDurationShort(goalSecs)}</span> goal
          </p>
          <div className="mt-2 h-1 w-full max-w-44 overflow-hidden rounded-full bg-bg-elevated">
            <div
              className={`h-full rounded-full ${
                data.todayGoalPercent >= 100 ? 'bg-status-complete' : 'bg-accent-primary'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, data.todayGoalPercent))}%` }}
            />
          </div>
          <p className="mt-1.5 font-mono text-[11px] tabular-nums text-text-muted">
            {remainingToday > 0
              ? `${formatDurationShort(remainingToday)} left`
              : 'Daily goal reached'}
          </p>
        </div>

        <div className="border-[var(--border-subtle)] py-4 md:border-l md:px-5">
          <p className="text-xs text-text-secondary">Streak</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-text-primary">
            {data.currentStreak}{' '}
            <span className="text-sm font-normal text-text-secondary">
              {data.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">
            Longest{' '}
            <span className="font-mono tabular-nums">{data.longestStreak}</span>{' '}
            {data.longestStreak === 1 ? 'day' : 'days'}
          </p>
        </div>

        <div className="border-t border-[var(--border-subtle)] py-4 md:border-l md:border-t-0 md:px-5">
          <p className="text-xs text-text-secondary">Total studied</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-text-primary">
            {formatDurationShort(data.totalStudySec)}
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-text-secondary">
            {data.totalHours.toFixed(1)} hours wall-clock
          </p>
        </div>

        <div className="border-l border-t border-[var(--border-subtle)] py-4 md:border-t-0 md:pl-5">
          <p className="text-xs text-text-secondary">Silence saved</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-text-primary">
            {formatDurationShort(data.totalSilenceSavedSecs)}
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-text-secondary">
            Today {formatDurationShort(data.todaySilenceSavedSecs)}
          </p>
        </div>
      </section>

      <section
        aria-label="90-day study consistency"
        className="mt-8 border-b border-[var(--border-subtle)] pb-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-text-primary">90-day consistency</h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Each square is one local day; stronger green means more study time.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-text-muted">
            <span>Less</span>
            {HEATMAP_COLORS.map((color, index) => (
              <span
                key={index}
                className="h-3 w-3 rounded-sm"
                style={{ backgroundColor: color }}
              />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto pb-1">
          <div
            className="grid grid-flow-col grid-rows-7 gap-1"
            style={{ gridTemplateRows: 'repeat(7, minmax(0, 1fr))' }}
          >
            {data.heatmap.map((day) => (
              <div
                key={day.date}
                title={`${formatHeatmapDate(day.date)} · ${day.minutes} min`}
                aria-label={`${day.date}: ${day.minutes} minutes studied`}
                className="h-3.5 w-3.5 rounded-sm border border-black/10"
                style={{
                  backgroundColor: HEATMAP_COLORS[Math.min(4, Math.max(0, day.level))],
                }}
              />
            ))}
          </div>
        </div>
        <p className="mt-2 font-mono text-[10px] tabular-nums text-text-muted">
          {data.heatmap[0]?.date} to {data.heatmap[data.heatmap.length - 1]?.date}
        </p>
      </section>

      <section aria-label="Subject-wise hours" className="mt-8">
        <h2 className="text-sm font-medium text-text-primary">Subject hours</h2>
        {data.subjects.length === 0 ? (
          <p className="mt-3 text-sm text-text-secondary">
            No study time logged yet. Play a lecture for a few seconds to start tracking.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {data.subjects.map((entry) => (
              <div key={entry.subject}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-text-primary">{entry.subject}</span>
                  <span className="shrink-0 font-mono tabular-nums text-text-secondary">
                    {formatDurationShort(entry.seconds)}{' '}
                    <span className="text-text-muted">· {entry.percent}%</span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg-elevated">
                  <div
                    className="h-full rounded-full bg-accent-primary transition-[width]"
                    style={{ width: `${Math.max(2, Math.min(100, entry.percent))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
