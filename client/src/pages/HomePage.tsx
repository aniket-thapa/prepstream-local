import { Link } from 'react-router-dom';
import { ArrowRight, FolderOpen, FolderPlus, Play } from 'lucide-react';
import { useCourses, useFolders, useHome } from '../api/hooks';
import { CourseCard } from '../components/course/CourseCard';
import { formatDurationShort, formatTime } from '../utils/format';

const CARD_GRID = 'grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

function HomeSkeleton() {
  return (
    <div>
      <div className="h-6 w-28 animate-pulse rounded bg-bg-elevated" />
      <div className="mt-6 grid gap-5 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] md:items-center">
        <div className="aspect-video w-full animate-pulse rounded-xl bg-bg-surface" />
        <div className="space-y-3">
          <div className="h-5 w-3/4 animate-pulse rounded bg-bg-elevated" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-bg-elevated" />
          <div className="h-9 w-28 animate-pulse rounded-lg bg-bg-elevated" />
        </div>
      </div>
      <div className="mt-8 grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index}>
            <div className="aspect-video w-full animate-pulse rounded-xl bg-bg-surface" />
            <div className="mt-2.5 h-4 w-4/5 animate-pulse rounded bg-bg-elevated" />
            <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-bg-elevated" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function HomePage() {
  const foldersQuery = useFolders();
  const homeQuery = useHome();
  const coursesQuery = useCourses({ sort: 'recent' });
  const folders = foldersQuery.data ?? [];
  const home = homeQuery.data;
  const recentCourses = (coursesQuery.data ?? []).slice(0, 8);

  const loading = homeQuery.isLoading || foldersQuery.isLoading || coursesQuery.isLoading;

  if (loading) {
    return <HomeSkeleton />;
  }

  if (homeQuery.isError) {
    return (
      <div className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
        {homeQuery.error instanceof Error
          ? homeQuery.error.message
          : 'Unable to load your home dashboard.'}
      </div>
    );
  }

  const continueItem = home?.continueWatching ?? null;
  const todayStats = home?.todayStats;
  const showEmptyLibrary =
    folders.length === 0 && recentCourses.length === 0 && !continueItem;

  return (
    <div>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-[-0.015em] text-text-primary">Home</h1>
        {todayStats && (
          <span
            className={`font-mono text-xs tabular-nums ${
              todayStats.goalPercent >= 100 ? 'text-status-complete' : 'text-text-secondary'
            }`}
          >
            Today: {formatDurationShort(todayStats.studiedSec)} /{' '}
            {formatDurationShort(todayStats.goalSec)}
          </span>
        )}
      </header>

      {continueItem && (
        <section className="mt-6 border-b border-[var(--border-subtle)] pb-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-text-primary">Continue watching</h2>
            <Link
              to="/history"
              className="text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
            >
              {home?.continueWatchingList && home.continueWatchingList.length > 1
                ? `${home.continueWatchingList.length} in progress`
                : 'History'}
            </Link>
          </div>

          <div className="mt-3 grid gap-5 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] md:items-center">
            <Link
              to={`/watch/${continueItem.videoId}`}
              className="group relative block aspect-video overflow-hidden rounded-xl bg-bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
              aria-label={`Resume ${continueItem.title}`}
            >
              <img
                src={`/api/stream/thumb/${continueItem.thumbnailVideoId}`}
                alt=""
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/60">
                <div
                  className="h-full bg-status-progress"
                  style={{ width: `${Math.min(100, continueItem.progressPercent)}%` }}
                />
              </div>
            </Link>

            <div className="min-w-0">
              <h3
                className="text-lg font-semibold leading-snug text-text-primary line-clamp-2"
                title={continueItem.title}
              >
                {continueItem.title}
              </h3>
              <p className="mt-1.5 truncate text-sm text-text-secondary">
                {[
                  continueItem.courseTitle || continueItem.playlistTitle,
                  continueItem.subject,
                ]
                  .filter((value, index, items) => value && items.indexOf(value) === index)
                  .join(' · ')}{' '}
                ·{' '}
                <span className="font-mono tabular-nums text-text-secondary">
                  {formatTime(continueItem.lastPositionSec)} / {formatTime(continueItem.durationSec)}
                </span>
              </p>
              <div className="mt-4">
                <Link
                  to={`/watch/${continueItem.videoId}`}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base"
                >
                  <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                  Resume
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {!continueItem && !showEmptyLibrary && (
        <section className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-7">
          <div>
            <h2 className="text-base font-semibold text-text-primary">Continue watching</h2>
            <p className="mt-1 text-sm text-text-secondary">
              Start a lecture and your resume point appears here.
            </p>
          </div>
          <Link
            to="/courses"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            Browse courses
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      )}

      {showEmptyLibrary ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <FolderOpen className="h-6 w-6 text-text-muted" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-text-primary">Add your lecture folders</h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-text-secondary">
            Register a local folder with downloaded lectures. PrepStream indexes it in lecture
            order without changing your files.
          </p>
          <Link
            to="/settings"
            className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-accent-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            Add lecture folder
          </Link>
        </div>
      ) : (
        recentCourses.length > 0 && (
          <section className="mt-7">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-text-primary">Recent courses</h2>
              <Link
                to="/courses"
                className="text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
              >
                All courses
              </Link>
            </div>
            <div className={`mt-4 ${CARD_GRID}`}>
              {recentCourses.map((course) => (
                <CourseCard key={course.courseKey} course={course} />
              ))}
            </div>
          </section>
        )
      )}
    </div>
  );
}
