import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Play, Search, X } from 'lucide-react';
import { useClearHistory, useDeleteHistoryItem, useHistory } from '../api/hooks';
import type { HistoryItem } from '../api/types';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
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

  const buckets: Record<'Today' | 'Yesterday' | 'This week' | 'Earlier', HistoryItem[]> = {
    Today: [],
    Yesterday: [],
    'This week': [],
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
      buckets['This week'].push(item);
    } else {
      buckets.Earlier.push(item);
    }
  }

  return (['Today', 'Yesterday', 'This week', 'Earlier'] as const)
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
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-[-0.015em] text-text-primary">History</h1>
        {totalItems > 0 && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setConfirmClear(true)}
            disabled={clearHistory.isPending}
            className="text-text-secondary hover:text-status-danger"
          >
            Clear history
          </Button>
        )}
      </header>

      <section className="mt-4 flex flex-col gap-2 border-y border-[var(--border-subtle)] py-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <Input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search history"
            aria-label="Search watch history"
            className="h-9 pl-9 text-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear history search"
              className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <Select
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          aria-label="Filter history by subject"
          className="h-9 w-auto shrink-0 text-xs sm:min-w-36"
        >
          <option value="">All subjects</option>
          {subjectOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </section>

      {historyQuery.isError && (
        <div className="mt-4 border-b border-status-danger/30 pb-3 text-sm text-status-danger">
          {historyQuery.error instanceof Error
            ? historyQuery.error.message
            : 'Unable to load watch history.'}
        </div>
      )}

      {historyQuery.isLoading && (
        <div className="mt-4">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="flex gap-4 border-b border-[var(--border-subtle)] py-3"
            >
              <div className="aspect-video w-32 shrink-0 animate-pulse rounded-lg bg-bg-surface sm:w-40" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 animate-pulse rounded bg-bg-elevated" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-bg-elevated" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-bg-elevated" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!historyQuery.isLoading && !historyQuery.isError && totalItems === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <History className="h-6 w-6 text-text-muted" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-text-primary">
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
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-accent-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              Browse courses
            </Link>
          )}
        </div>
      )}

      {groups.map((group) => (
        <section key={group.label} className="mt-6">
          <h2 className="text-sm font-medium text-text-primary">{group.label}</h2>
          <div className="mt-2 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {group.items.map((item) => (
              <div
                key={item.id}
                className="group flex items-start gap-3 py-3 transition-colors hover:bg-bg-elevated/30 sm:gap-4"
              >
                <Link
                  to={`/watch/${item.videoId}`}
                  className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-bg-elevated sm:w-40"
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
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-black/60">
                      <div
                        className="h-full bg-status-progress"
                        style={{ width: `${Math.min(100, item.progressPercent)}%` }}
                      />
                    </div>
                  )}
                  {item.isCompleted && (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-status-complete" />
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
                  <p className="mt-1 truncate text-xs text-text-muted">
                    {item.isCompleted ? (
                      <span className="text-status-complete">Completed</span>
                    ) : item.positionSec > 1 ? (
                      <span className="font-mono tabular-nums">
                        Resumed at {formatTime(item.positionSec)}
                      </span>
                    ) : (
                      'Started'
                    )}
                    <span aria-hidden="true"> · </span>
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
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-muted opacity-100 transition-opacity hover:bg-bg-hover hover:text-status-danger focus-visible:opacity-100 disabled:opacity-40 sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}

      {historyQuery.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void historyQuery.fetchNextPage()}
            loading={historyQuery.isFetchingNextPage}
          >
            Load more
          </Button>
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
