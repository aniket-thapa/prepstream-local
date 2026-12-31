import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Cloud,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Library,
  Loader2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  useCourses,
  useFolders,
  usePlaylists,
  useRescanFolders,
  useSyncCompletionInvalidation,
} from '../api/hooks';
import type {
  CourseFilters,
  CourseSummary,
  PlaylistFilters,
  PlaylistSummary,
} from '../api/types';
import { CourseCard } from '../components/course/CourseCard';
import { EditCourseModal } from '../components/course/EditCourseModal';
import { CustomPlaylistManager } from '../components/playlist/CustomPlaylistManager';
import { EditPlaylistModal } from '../components/playlist/EditPlaylistModal';
import { PlaylistCard } from '../components/playlist/PlaylistCard';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.trim().length > 0))].sort((a, b) =>
    collator.compare(a, b),
  );
}

export function CoursesPage() {
  const [examTag, setExamTag] = useState('');
  const [subject, setSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [sourceType, setSourceType] = useState<'' | 'LOCAL' | 'GDRIVE'>('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<NonNullable<PlaylistFilters['sort']>>('recent');
  const [editingPlaylist, setEditingPlaylist] = useState<PlaylistSummary | null>(null);
  const [editingCourse, setEditingCourse] = useState<CourseSummary | null>(null);
  const [view, setView] = useState<'library' | 'custom'>('library');
  const [libraryView, setLibraryView] = useState<'grouped' | 'flat'>('grouped');

  const deferredSearch = useDeferredValue(search);
  const syncQuery = useSyncCompletionInvalidation();
  const isScanning = Boolean(syncQuery.data?.isScanning || syncQuery.data?.isDriveSyncing);
  const rescan = useRescanFolders();

  const foldersQuery = useFolders();

  const baseFilters = {
    examTag: examTag || undefined,
    subject: subject || undefined,
    teacher: teacher || undefined,
    sourceType: sourceType || undefined,
    search: deferredSearch.trim() || undefined,
    sort,
  };

  const allPlaylistsQuery = usePlaylists({});
  const filteredPlaylistsQuery = usePlaylists(baseFilters);
  const allCoursesQuery = useCourses({});
  const filteredCoursesQuery = useCourses(baseFilters as CourseFilters);

  const allPlaylists = allPlaylistsQuery.data ?? [];
  const visiblePlaylists = filteredPlaylistsQuery.data ?? [];
  const allCourses = allCoursesQuery.data ?? [];
  const visibleCourses = filteredCoursesQuery.data ?? [];
  const folders = foldersQuery.data ?? [];

  const examOptions = useMemo(
    () => uniqueSorted(allPlaylists.map((playlist) => playlist.examTag)),
    [allPlaylists],
  );
  const subjectOptions = useMemo(
    () => uniqueSorted(allPlaylists.map((playlist) => playlist.subject)),
    [allPlaylists],
  );
  const teacherOptions = useMemo(
    () => uniqueSorted(allPlaylists.map((playlist) => playlist.teacher)),
    [allPlaylists],
  );

  const hasActiveFilters = Boolean(
    examTag || subject || teacher || sourceType || search.trim(),
  );
  const clearFilters = () => {
    setExamTag('');
    setSubject('');
    setTeacher('');
    setSourceType('');
    setSearch('');
  };

  const handleRescan = () => {
    rescan.mutate(undefined);
  };

  const grouped = libraryView === 'grouped';
  const libraryLoading = grouped
    ? allCoursesQuery.isLoading || filteredCoursesQuery.isLoading
    : allPlaylistsQuery.isLoading || filteredPlaylistsQuery.isLoading;
  const libraryError = grouped
    ? allCoursesQuery.isError
      ? allCoursesQuery.error
      : filteredCoursesQuery.isError
        ? filteredCoursesQuery.error
        : null
    : allPlaylistsQuery.isError
      ? allPlaylistsQuery.error
      : filteredPlaylistsQuery.isError
        ? filteredPlaylistsQuery.error
        : null;
  const totalLibraryItems = grouped ? allCourses.length : allPlaylists.length;
  const visibleCount = grouped ? visibleCourses.length : visiblePlaylists.length;

  const selectClasses =
    'h-9 rounded-lg border border-border-subtle bg-bg-surface px-2.5 text-xs text-text-primary focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30';

  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
            Courses &amp; Playlists
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Courses grouped from local lecture roots and selected Google Drive folders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isScanning && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg-surface px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-text-secondary">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-primary" aria-hidden="true" />
              {syncQuery.data && syncQuery.data.totalFiles > 0
                ? `Indexing ${syncQuery.data.processedFiles}/${syncQuery.data.totalFiles}`
                : 'Indexing...'}
            </span>
          )}
          <button
            type="button"
            onClick={handleRescan}
            disabled={isScanning || rescan.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isScanning || rescan.isPending ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Rescan Library
          </button>
        </div>
      </header>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border-subtle bg-bg-surface p-1">
          <button
            type="button"
            onClick={() => setView('library')}
            aria-pressed={view === 'library'}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              view === 'library'
                ? 'bg-bg-hover text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Library
          </button>
          <button
            type="button"
            onClick={() => setView('custom')}
            aria-pressed={view === 'custom'}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              view === 'custom'
                ? 'bg-bg-hover text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Custom Playlists
          </button>
        </div>

        {view === 'library' && (
          <div
            role="group"
            aria-label="Library view"
            className="inline-flex rounded-lg border border-border-subtle bg-bg-surface p-1"
          >
            <button
              type="button"
              onClick={() => setLibraryView('grouped')}
              aria-pressed={grouped}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                grouped
                  ? 'bg-bg-hover text-text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Courses (Grouped)
            </button>
            <button
              type="button"
              onClick={() => setLibraryView('flat')}
              aria-pressed={!grouped}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                !grouped
                  ? 'bg-bg-hover text-text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              All Topics (Flat)
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(
          [
            { value: '', label: 'All', icon: null },
            { value: 'LOCAL', label: 'Local', icon: HardDrive },
            { value: 'GDRIVE', label: 'Google Drive', icon: Cloud },
          ] as const
        ).map((option) => {
          const Icon = option.icon;
          const active = sourceType === option.value;
          return (
            <button
              key={option.value || 'all'}
              type="button"
              onClick={() => setSourceType(option.value)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                  : 'border-border-subtle bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary'
              }`}
            >
              {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
              {option.label}
            </button>
          );
        })}
      </div>

      {view === 'custom' ? (
        <div className="mt-5">
          <CustomPlaylistManager />
        </div>
      ) : (
        <>
          {totalLibraryItems > 0 && (
            <section className="mt-5 rounded-xl border border-border-subtle bg-bg-surface p-3">
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={
                      grouped
                        ? 'Search courses, subjects, teachers...'
                        : 'Search topics, subjects, teachers...'
                    }
                    aria-label={grouped ? 'Search courses' : 'Search playlists'}
                    className="h-9 w-full rounded-lg border border-border-subtle bg-bg-base px-9 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SlidersHorizontal
                    className="hidden h-4 w-4 text-text-muted sm:block"
                    aria-hidden="true"
                  />
                  <select
                    value={examTag}
                    onChange={(event) => setExamTag(event.target.value)}
                    aria-label="Filter by exam"
                    className={selectClasses}
                  >
                    <option value="">All Exams</option>
                    {examOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>

                  <select
                    value={subject}
                    onChange={(event) => setSubject(event.target.value)}
                    aria-label="Filter by subject"
                    className={selectClasses}
                  >
                    <option value="">All Subjects</option>
                    {subjectOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>

                  <select
                    value={teacher}
                    onChange={(event) => setTeacher(event.target.value)}
                    aria-label="Filter by teacher"
                    className={selectClasses}
                  >
                    <option value="">All Teachers</option>
                    {teacherOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>

                  <select
                    value={sort}
                    onChange={(event) =>
                      setSort(event.target.value as NonNullable<PlaylistFilters['sort']>)
                    }
                    aria-label={grouped ? 'Sort courses' : 'Sort topics'}
                    className={selectClasses}
                  >
                    <option value="recent">Recently Updated</option>
                    <option value="title">Title A-Z</option>
                    <option value="progress">Most Completed</option>
                    <option value="remaining">Least Remaining</option>
                    <option value="videos">Most Lectures</option>
                  </select>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="h-9 rounded-lg px-2.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {libraryError && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
              <span>
                {libraryError instanceof Error ? libraryError.message : 'Unable to load library.'}
              </span>
              <button
                type="button"
                onClick={() =>
                  void (grouped ? allCoursesQuery.refetch() : allPlaylistsQuery.refetch())
                }
                className="rounded-lg border border-status-danger/40 px-3 py-1.5 text-xs font-medium hover:bg-status-danger/15"
              >
                Retry
              </button>
            </div>
          )}

          {libraryLoading && totalLibraryItems === 0 && (
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <div
                  key={index}
                  className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
                >
                  <div className="aspect-video animate-pulse bg-bg-elevated" />
                  <div className="space-y-2.5 p-3.5">
                    <div className="h-4 w-4/5 animate-pulse rounded bg-bg-elevated" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-bg-elevated" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-bg-elevated" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!libraryLoading && !libraryError && totalLibraryItems === 0 && (
            <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-surface px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-bg-elevated text-accent-primary">
                {folders.length === 0 ? (
                  <FolderOpen className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <Library className="h-6 w-6" aria-hidden="true" />
                )}
              </span>
              <h2 className="mt-4 text-lg font-semibold text-text-primary">
                {folders.length === 0 ? 'No lecture folders yet' : 'No courses indexed yet'}
              </h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary">
                {folders.length === 0
                  ? 'Register a local folder of video lectures. PrepStream groups its subfolders into ordered topics inside a course.'
                  : 'Folders are registered, but no video folders were found. Add lectures and rescan, or check that your drive is connected.'}
              </p>
              {folders.length === 0 ? (
                <Link
                  to="/settings"
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                >
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  Add Lecture Folder
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleRescan}
                  disabled={isScanning}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Rescan Library
                </button>
              )}
            </div>
          )}

          {!libraryLoading &&
            !libraryError &&
            totalLibraryItems > 0 &&
            visibleCount === 0 && (
              <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-surface px-6 py-12 text-center">
                <SlidersHorizontal className="h-7 w-7 text-text-muted" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-text-primary">
                  No {grouped ? 'courses' : 'topics'} match these filters
                </h2>
                <p className="mt-1 text-sm text-text-secondary">
                  Try a different source, exam, subject, teacher, or search term.
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-4 rounded-lg border border-border-subtle bg-bg-elevated px-3.5 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-hover"
                >
                  Clear Filters
                </button>
              </div>
            )}

          {visibleCount > 0 && (
            <>
              <div className="mt-5 flex items-center justify-between text-xs text-text-secondary">
                <span className="font-mono tabular-nums">
                  {visibleCount}{' '}
                  {grouped
                    ? visibleCount === 1
                      ? 'course'
                      : 'courses'
                    : visibleCount === 1
                      ? 'topic'
                      : 'topics'}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {grouped
                  ? visibleCourses.map((course) => (
                      <CourseCard
                        key={course.courseKey}
                        course={course}
                        onEdit={setEditingCourse}
                      />
                    ))
                  : visiblePlaylists.map((playlist) => (
                      <PlaylistCard
                        key={playlist.id}
                        playlist={playlist}
                        onEdit={setEditingPlaylist}
                      />
                    ))}
              </div>
            </>
          )}

          {rescan.isError && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-status-warning/40 bg-status-warning/10 px-3 py-2 text-xs text-status-warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {rescan.error instanceof Error
                  ? rescan.error.message
                  : 'Unable to start rescan.'}
              </span>
            </div>
          )}

          <EditPlaylistModal
            playlist={editingPlaylist}
            onClose={() => setEditingPlaylist(null)}
          />
        </>
      )}

      <EditCourseModal course={editingCourse} onClose={() => setEditingCourse(null)} />
    </div>
  );
}
