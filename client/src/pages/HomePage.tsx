import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock3,
  Flame,
  FolderOpen,
  FolderPlus,
  Play,
  Target,
} from 'lucide-react';
import { useFolders, useHome } from '../api/hooks';
import { PlaylistCard } from '../components/playlist/PlaylistCard';
import { formatDurationShort, formatTime } from '../utils/format';

function GoalRing({ percent }: { percent: number }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  return (
    <div className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 72 72" className="h-[72px] w-[72px] -rotate-90">
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke="var(--bg-hover)"
          strokeWidth="7"
        />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke={clamped >= 100 ? 'var(--status-complete)' : 'var(--accent-primary)'}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute font-mono text-sm font-semibold tabular-nums text-text-primary">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}

export function HomePage() {
  const foldersQuery = useFolders();
  const homeQuery = useHome();
  const folders = foldersQuery.data ?? [];
  const home = homeQuery.data;

  const showEmptyLibrary =
    !foldersQuery.isLoading &&
    !homeQuery.isLoading &&
    folders.length === 0 &&
    (home?.recentPlaylists.length ?? 0) === 0;

  if (homeQuery.isLoading || foldersQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl">
        <div className="h-8 w-40 animate-pulse rounded bg-bg-elevated" />
        <div className="mt-6 h-24 w-full animate-pulse rounded-xl bg-bg-surface" />
        <div className="mt-5 aspect-[21/8] w-full animate-pulse rounded-xl bg-bg-surface" />
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
            >
              <div className="aspect-video animate-pulse bg-bg-elevated" />
              <div className="space-y-2.5 p-3.5">
                <div className="h-4 w-4/5 animate-pulse rounded bg-bg-elevated" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-bg-elevated" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (homeQuery.isError) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
        {homeQuery.error instanceof Error
          ? homeQuery.error.message
          : 'Unable to load your home dashboard.'}
      </div>
    );
  }

  const continueItem = home?.continueWatching ?? null;
  const todayStats = home?.todayStats;
  const recentPlaylists = home?.recentPlaylists ?? [];

  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
            {home?.profile.name ?? 'Default'} study dashboard
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text-primary">
            Home
          </h1>
        </div>
        <Link
          to="/analytics"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
        >
          Study Analytics
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </header>

      {todayStats && (
        <section className="mt-5 rounded-xl border border-border-subtle bg-bg-surface p-4">
          <div className="flex flex-wrap items-center gap-4">
            <GoalRing percent={todayStats.goalPercent} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-text-muted">
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                Daily Goal
              </p>
              <p className="mt-1 flex flex-wrap items-baseline gap-1.5 text-sm text-text-primary">
                <span className="font-mono text-lg font-semibold tabular-nums">
                  {formatDurationShort(todayStats.studiedSec)}
                </span>
                <span className="text-text-secondary">studied today</span>
                <span className="text-border-subtle" aria-hidden="true">
                  •
                </span>
                <span className="font-mono tabular-nums text-text-secondary">
                  {formatDurationShort(todayStats.goalSec)} goal
                </span>
              </p>
              <div className="mt-2 h-1.5 max-w-md overflow-hidden rounded-full bg-bg-elevated">
                <div
                  className={`h-full transition-[width] ${
                    todayStats.goalPercent >= 100 ? 'bg-status-complete' : 'bg-accent-primary'
                  }`}
                  style={{ width: `${Math.min(100, todayStats.goalPercent)}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-5">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-text-muted">
                  <Flame className="h-3.5 w-3.5 text-status-warning" aria-hidden="true" />
                  Streak
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-text-primary">
                  {todayStats.currentStreak}{' '}
                  <span className="text-xs font-normal text-text-secondary">
                    {todayStats.currentStreak === 1 ? 'day' : 'days'}
                  </span>
                </p>
              </div>
              <div className="hidden sm:block">
                <p className="text-[11px] uppercase tracking-wider text-text-muted">
                  Best streak
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-text-primary">
                  {todayStats.longestStreak}{' '}
                  <span className="text-xs font-normal text-text-secondary">
                    {todayStats.longestStreak === 1 ? 'day' : 'days'}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {continueItem ? (
        <section className="mt-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-text-primary">Continue Watching</h2>
            {home?.continueWatchingList && home.continueWatchingList.length > 1 && (
              <span className="font-mono text-[11px] tabular-nums text-text-muted">
                {home.continueWatchingList.length} in progress
              </span>
            )}
          </div>

          <div className="mt-3 overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
            <div className="grid gap-0 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
              <Link
                to={`/watch/${continueItem.videoId}`}
                className="group relative block aspect-video overflow-hidden bg-bg-elevated md:aspect-auto md:min-h-[220px]"
                aria-label={`Resume ${continueItem.title}`}
              >
                <img
                  src={`/api/stream/thumb/${continueItem.thumbnailVideoId}`}
                  alt=""
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/10" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white shadow-xl transition-transform group-hover:scale-105">
                    <Play className="ml-0.5 h-6 w-6" fill="currentColor" aria-hidden="true" />
                  </span>
                </span>
                <div className="absolute inset-x-0 bottom-0 h-[4px] bg-black/60">
                  <div
                    className="h-full bg-status-danger"
                    style={{ width: `${Math.min(100, continueItem.progressPercent)}%` }}
                  />
                </div>
              </Link>

              <div className="flex flex-col justify-between gap-4 p-4 sm:p-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium text-text-secondary">
                      {continueItem.examTag}
                    </span>
                    <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium text-text-secondary">
                      {continueItem.subject}
                    </span>
                    <span className="truncate text-[11px] text-text-muted">
                      {continueItem.teacher}
                    </span>
                  </div>
                  <h3
                    className="mt-2 text-lg font-semibold leading-snug text-text-primary line-clamp-2"
                    title={continueItem.title}
                  >
                    {continueItem.title}
                  </h3>
                  <p className="mt-1 text-sm text-text-secondary line-clamp-1">
                    {continueItem.playlistTitle}
                  </p>
                  <p className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-xs tabular-nums text-text-secondary">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Resume at {formatTime(continueItem.lastPositionSec)} /{' '}
                    {formatTime(continueItem.durationSec)}
                    <span className="text-border-subtle">•</span>
                    {continueItem.progressPercent}% watched
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/watch/${continueItem.videoId}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                  >
                    <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                    Resume Lecture
                  </Link>
                  <Link
                    to="/history"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
                  >
                    View History
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {home?.continueWatchingList && home.continueWatchingList.length > 1 && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {home.continueWatchingList.slice(1).map((item) => (
                <Link
                  key={`${item.videoId}-${item.updatedAt}`}
                  to={`/watch/${item.videoId}`}
                  className="group flex items-center gap-3 rounded-xl border border-border-subtle bg-bg-surface p-2.5 transition-colors hover:bg-bg-hover"
                >
                  <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-bg-elevated">
                    <img
                      src={`/api/stream/thumb/${item.thumbnailVideoId}`}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/60">
                      <div
                        className="h-full bg-status-danger"
                        style={{ width: `${Math.min(100, item.progressPercent)}%` }}
                      />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium leading-snug text-text-primary line-clamp-2">
                      {item.title}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-text-muted">
                      {item.playlistTitle}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] tabular-nums text-text-secondary">
                      {formatTime(item.lastPositionSec)} / {formatTime(item.durationSec)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      ) : (
        !showEmptyLibrary && (
          <section className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border-subtle bg-bg-surface px-4 py-4">
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Continue Watching</h2>
              <p className="mt-1 text-xs text-text-secondary">
                Start a lecture and your exact resume point will appear here automatically.
              </p>
            </div>
            <Link
              to="/courses"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
            >
              Browse Courses
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </section>
        )
      )}

      {showEmptyLibrary ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-surface px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-bg-elevated text-accent-primary">
            <FolderOpen className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-text-primary">
            Start your offline library
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary">
            Register a local folder with your downloaded lectures. PrepStream will index it
            in natural lecture order without touching your files.
          </p>
          <Link
            to="/settings"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            Add Lecture Folder
          </Link>
        </div>
      ) : (
        recentPlaylists.length > 0 && (
          <section className="mt-8">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-text-primary">Recent Playlists</h2>
              <Link
                to="/courses"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary transition-colors hover:text-accent-hover"
              >
                All courses
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {recentPlaylists.map((playlist) => (
                <PlaylistCard key={playlist.id} playlist={playlist} />
              ))}
            </div>
          </section>
        )
      )}
    </div>
  );
}
