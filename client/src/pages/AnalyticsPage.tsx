import {
  BarChart3,
  CheckCircle2,
  Clock3,
  Flame,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useAnalytics } from '../api/hooks';
import { formatDurationShort } from '../utils/format';

function GoalRing({ percent }: { percent: number }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg viewBox="0 0 110 110" className="h-24 w-24 -rotate-90">
        <circle cx="55" cy="55" r={radius} fill="none" stroke="var(--bg-hover)" strokeWidth="10" />
        <circle
          cx="55"
          cy="55"
          r={radius}
          fill="none"
          stroke={clamped >= 100 ? 'var(--status-complete)' : 'var(--accent-primary)'}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute text-center">
        <p className="font-mono text-xl font-semibold tabular-nums text-text-primary">
          {Math.round(clamped)}%
        </p>
        <p className="text-[10px] uppercase tracking-wider text-text-muted">Goal</p>
      </div>
    </div>
  );
}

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
      <div className="mx-auto max-w-6xl">
        <div className="h-8 w-40 animate-pulse rounded bg-bg-elevated" />
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[0, 1, 2, 3, 4].map((index) => (
            <div key={index} className="h-32 animate-pulse rounded-xl bg-bg-surface" />
          ))}
        </div>
        <div className="mt-5 h-48 animate-pulse rounded-xl bg-bg-surface" />
      </div>
    );
  }

  if (analyticsQuery.isError || !data) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
        {analyticsQuery.error instanceof Error
          ? analyticsQuery.error.message
          : 'Unable to load study analytics.'}
      </div>
    );
  }

  const goalSecs = data.dailyGoalMins * 60;
  const remainingToday = Math.max(0, goalSecs - data.todayStudySec);

  return (
    <div className="mx-auto max-w-6xl">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Study Analytics
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Wall-clock study consistency, streaks, and subject balance across your local profile.
        </p>
      </header>

      <section className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-surface p-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              Today
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-text-primary">
              {formatDurationShort(data.todayStudySec)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-text-secondary">
              {remainingToday > 0
                ? `${formatDurationShort(remainingToday)} left of ${formatDurationShort(goalSecs)}`
                : 'Daily goal reached'}
            </p>
          </div>
          <GoalRing percent={data.todayGoalPercent} />
        </div>

        <div className="rounded-xl border border-border-subtle bg-bg-surface p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            <Flame className="h-3.5 w-3.5 text-status-warning" aria-hidden="true" />
            Current Streak
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-text-primary">
            {data.currentStreak}{' '}
            <span className="text-sm font-normal text-text-secondary">
              {data.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">
            Longest streak:{' '}
            <span className="font-mono tabular-nums">{data.longestStreak}</span>{' '}
            {data.longestStreak === 1 ? 'day' : 'days'}
          </p>
        </div>

        <div className="rounded-xl border border-border-subtle bg-bg-surface p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            <TrendingUp className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
            Total Studied
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-text-primary">
            {formatDurationShort(data.totalStudySec)}
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-text-secondary">
            {data.totalHours.toFixed(1)} hours wall-clock
          </p>
        </div>

        <div className="rounded-xl border border-border-subtle bg-bg-surface p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            <CheckCircle2 className="h-3.5 w-3.5 text-status-complete" aria-hidden="true" />
            Lectures Completed
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-text-primary">
            {data.totalCompletedVideos}
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">Marked complete across all courses</p>
        </div>

        <div className="rounded-xl border border-border-subtle bg-bg-surface p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            <Zap className="h-3.5 w-3.5 text-status-complete" aria-hidden="true" />
            Time Saved by Skip Silence
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-text-primary">
            {formatDurationShort(data.totalSilenceSavedSecs)}{' '}
            <span className="text-sm font-normal text-text-secondary">saved</span>
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-text-secondary">
            Today: {formatDurationShort(data.todaySilenceSavedSecs)} saved
          </p>
        </div>
      </section>

      <section className="mt-5 rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-text-primary">
              90-Day Study Consistency
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Each square is one local day; greener means more wall-clock study time.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-text-muted">
            <span>Less</span>
            {HEATMAP_COLORS.map((color, index) => (
              <span
                key={index}
                className="h-3 w-3 rounded-[3px]"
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
                title={`${formatHeatmapDate(day.date)} — ${day.minutes} min`}
                aria-label={`${day.date}: ${day.minutes} minutes studied`}
                className="h-3.5 w-3.5 rounded-[3px] border border-black/10"
                style={{
                  backgroundColor: HEATMAP_COLORS[Math.min(4, Math.max(0, day.level))],
                }}
              />
            ))}
          </div>
        </div>
        <p className="mt-2 font-mono text-[10px] tabular-nums text-text-muted">
          {data.heatmap[0]?.date} → {data.heatmap[data.heatmap.length - 1]?.date}
        </p>
      </section>

      <section className="mt-5 rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-accent-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-text-primary">Subject-Wise Hours</h2>
        </div>
        {data.subjects.length === 0 ? (
          <div className="mt-4 flex flex-col items-center py-8 text-center">
            <Clock3 className="h-6 w-6 text-text-muted" aria-hidden="true" />
            <p className="mt-2 text-sm text-text-secondary">
              No study time logged yet. Play a lecture for a few seconds to start tracking.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            {data.subjects.map((entry) => (
              <div key={entry.subject}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-text-primary">{entry.subject}</span>
                  <span className="shrink-0 font-mono tabular-nums text-text-secondary">
                    {formatDurationShort(entry.seconds)}{' '}
                    <span className="text-text-muted">· {entry.percent}%</span>
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-bg-elevated">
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
