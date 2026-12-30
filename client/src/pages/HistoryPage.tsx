import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock3,
  History,
  Loader2,
  Play,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useClearHistory, useDeleteHistoryItem, useHistory } from '../api/hooks';
import type { HistoryItem } from '../api/types';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { formatTime } from '../utils/format';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function groupHistory(items: HistoryItem[]): Array<{ label: string; items: HistoryItem[] }> {
  const now = new Date();
  const todayStart = startOfDay(now).getTime();
  const yesterdayStart = todayStart - 86_400_000;
  const weekStart = todayStart - 6 * 86_400_000;

  const buckets: Record<'Today' | 'Yesterday' | 'This Week' | 'Earlier', HistoryItem[]> = {
    Today: [],
    Yesterday: [],
    'This Week': [],
    Earlier: [],
  };

  for (const item of items) {
    const time = new Date(item.watchedAt).getTime();
    if (Number.isNaN(time)) {
      buckets.Earlier.push(item);
    } else if (time >= todayStart) {
      buckets.Today.push(item);
    } else if (time >= yesterdayStart) {
      buckets.Yesterday.push(item);
    } else if (time >= weekStart) {
      buckets['This Week'].push(item);
    } else {
      buckets.Earlier.push(item);
    }
  }

  return (['Today', 'Yesterday', 'This Week', 'Earlier'] as const)
    .filter((label) => buckets[label].length > 0)
    .map((label) => ({ label, items: buckets[label] }));
}

function formatWatchedTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (startOfDay(date).getTime() === startOfDay(now).getTime()) {
    return time;
  }
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${time}`;
}

export function HistoryPage() {
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const historyQuery = useHistory(search, subject);
  const deleteItem = useDeleteHistoryItem();
  const clearHistory = useClearHistory();

  const pages = historyQuery.data?.pages ?? [];
  const items = useMemo(() => pages.flatMap((page) => page.items), [pages]);
  const groups = useMemo(() => groupHistory(items), [items]);
  const subjectOptions = useMemo(
    () =>
      [...new Set(items.map((item) => item.playlist.subject).filter(Boolean))].sort((a, b) =>
        collator.compare(a, b),
      ),
    [items],
  );

  const totalItems = items.length;
  const hasFilters = Boolean(search.trim() || subject);

  return (
    <div className="mx-auto max-w-5xl">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
            Watch History
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Everything you studied, grouped chronologically. Re-watches create fresh entries.
          </p>
        </div>
        {totalItems > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={clearHistory.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-1.5 text-xs font-medium text-status-danger transition-colors hover:bg-status-danger/15 disabled:opacity-60"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear All History
          </button>
        )}
      </header>

      <section className="mt-4 flex flex-col gap-2 rounded-xl border border-border-subtle bg-bg-surface p-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search history by lecture, teacher, exam..."
            aria-label="Search watch history"
            className="h-9 w-full rounded-lg border border-border-subtle bg-bg-base px-9 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear history search"
              className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <select
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          aria-label="Filter history by subject"
          className="h-9 rounded-lg border border-border-subtle bg-bg-base px-2.5 text-xs text-text-primary focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
        >
          <option value="">All Subjects</option>
          {subjectOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </section>

      {historyQuery.isError && (
        <div className="mt-4 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
          {historyQuery.error instanceof Error
            ? historyQuery.error.message
            : 'Unable to load watch history.'}
        </div>
      )}

      {historyQuery.isLoading && (
        <div className="mt-5 space-y-3">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-[92px] animate-pulse rounded-xl border border-border-subtle bg-bg-surface"
            />
          ))}
        </div>
      )}

      {!historyQuery.isLoading && !historyQuery.isError && totalItems === 0 && (
        <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-surface px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-bg-elevated text-text-secondary">
            <History className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-text-primary">
            {hasFilters ? 'No history entries match' : 'No watch history yet'}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-text-secondary">
            {hasFilters
              ? 'Try a different search term or subject filter.'
              : 'Play any lecture and it will appear here with your exact resume position.'}
          </p>
          {!hasFilters && (
            <Link
              to="/courses"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              Browse Courses
            </Link>
          )}
        </div>
      )}

      {groups.map((group) => (
        <section key={group.label} className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
            {group.label}
          </h2>
          <div className="mt-2 divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
            {group.items.map((item) => (
              <div
                key={item.id}
                className="group flex items-center gap-3 p-3 transition-colors hover:bg-bg-hover/50"
              >
                <Link
                  to={`/watch/${item.videoId}`}
                  className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-bg-elevated sm:w-36"
                  aria-label={`Resume ${item.video.title}`}
                >
                  <img
                    src={`/api/stream/thumb/${item.videoId}`}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35">
                    <Play
                      className="h-6 w-6 text-white opacity-0 transition-opacity group-hover:opacity-100"
                      fill="currentColor"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1 py-0.5 font-mono text-[10px] font-medium tabular-nums text-text-primary">
                    {formatTime(item.video.durationSec)}
                  </span>
                  {!item.isCompleted && item.progressPercent > 0 && (
                    <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/60">
                      <div
                        className="h-full bg-status-danger"
                        style={{ width: `${Math.min(100, item.progressPercent)}%` }}
                      />
                    </div>
                  )}
                  {item.isCompleted && (
                    <div className="absolute inset-x-0 bottom-0 h-[3px] bg-status-complete" />
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <Link
                    to={`/watch/${item.videoId}`}
                    className="block text-sm font-medium leading-snug text-text-primary line-clamp-2 hover:text-accent-primary"
                    title={item.video.title}
                  >
                    {item.video.title}
                  </Link>
                  <p className="mt-1 truncate text-xs text-text-secondary">
                    {item.playlist.title} · {item.playlist.subject}
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="h-3 w-3" aria-hidden="true" />
                      {item.isCompleted ? (
                        <span className="inline-flex items-center gap-1 text-status-complete">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Completed
                        </span>
                      ) : item.positionSec > 1 ? (
                        <span className="font-mono tabular-nums">
                          Resumed at {formatTime(item.positionSec)}
                        </span>
                      ) : (
                        'Started'
                      )}
                    </span>
                    <span className="text-border-subtle">•</span>
                    <span className="font-mono tabular-nums">
                      {formatWatchedTime(item.watchedAt)}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => deleteItem.mutate(item.id)}
                  disabled={deleteItem.isPending}
                  aria-label={`Delete history entry for ${item.video.title}`}
                  title="Remove from history"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-status-danger/10 hover:text-status-danger disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}

      {historyQuery.hasNextPage && (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={() => void historyQuery.fetchNextPage()}
            disabled={historyQuery.isFetchingNextPage}
            className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-4 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-60"
          >
            {historyQuery.isFetchingNextPage && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            Load More
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="Clear all watch history?"
        description="This removes all history cards for this profile. Your resume positions, completed lectures, and notes remain intact."
        confirmLabel="Clear History"
        pending={clearHistory.isPending}
        errorMessage={clearHistory.error instanceof Error ? clearHistory.error.message : null}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          clearHistory.mutate(undefined, {
            onSuccess: () => setConfirmClear(false),
          });
        }}
      />
    </div>
  );
}
