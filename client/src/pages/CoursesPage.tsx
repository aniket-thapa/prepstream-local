import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  FolderOpen,
  FolderPlus,
  Library,
  Loader2,
  RefreshCw,
  Search,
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
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';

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

  return (
    <div>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-[-0.015em] text-text-primary">
          {view === 'custom' ? 'Custom playlists' : 'Courses'}
        </h1>
        <div className="flex items-center gap-2">
          {isScanning && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-text-secondary">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-primary" aria-hidden="true" />
              {syncQuery.data && syncQuery.data.totalFiles > 0
                ? `Indexing ${syncQuery.data.processedFiles}/${syncQuery.data.totalFiles}`
                : 'Indexing...'}
            </span>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setView((current) => (current === 'library' ? 'custom' : 'library'))}
          >
            {view === 'library' ? 'Custom playlists' : 'Back to courses'}
          </Button>
          {view === 'library' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={handleRescan}
              disabled={isScanning || rescan.isPending}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isScanning || rescan.isPending ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Rescan
            </Button>
          )}
        </div>
      </header>

      {view === 'custom' ? (
        <div className="mt-5">
          <CustomPlaylistManager />
        </div>
      ) : (
        <>
          {totalLibraryItems > 0 && (
            <div className="mt-4 flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5">
              <div className="relative min-w-[170px] flex-1 shrink-0">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={grouped ? 'Filter courses' : 'Filter topics'}
                  aria-label={grouped ? 'Filter courses' : 'Filter topics'}
                  className="h-9 pl-8 pr-8 text-xs"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <Select
                value={examTag}
                onChange={(event) => setExamTag(event.target.value)}
                aria-label="Filter by exam"
                className="h-9 w-auto max-w-[124px] shrink-0 text-xs"
              >
                <option value="">All exams</option>
                {examOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>

              <Select
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                aria-label="Filter by subject"
                className="h-9 w-auto max-w-[132px] shrink-0 text-xs"
              >
                <option value="">All subjects</option>
                {subjectOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>

              <Select
                value={sourceType}
                onChange={(event) =>
                  setSourceType(event.target.value as '' | 'LOCAL' | 'GDRIVE')
                }
                aria-label="Filter by source"
                className="h-9 w-auto max-w-[124px] shrink-0 text-xs"
              >
                <option value="">All sources</option>
                <option value="LOCAL">Local</option>
                <option value="GDRIVE">Google Drive</option>
              </Select>

              <Select
                value={teacher}
                onChange={(event) => setTeacher(event.target.value)}
                aria-label="Filter by teacher"
                className="h-9 w-auto max-w-[132px] shrink-0 text-xs"
              >
                <option value="">All teachers</option>
                {teacherOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>

              <Select
                value={sort}
                onChange={(event) =>
                  setSort(event.target.value as NonNullable<PlaylistFilters['sort']>)
                }
                aria-label={grouped ? 'Sort courses' : 'Sort topics'}
                className="h-9 w-auto max-w-[140px] shrink-0 text-xs"
              >
                <option value="recent">Recently updated</option>
                <option value="title">Title A-Z</option>
                <option value="progress">Most completed</option>
                <option value="remaining">Least remaining</option>
                <option value="videos">Most lectures</option>
              </Select>

              {hasActiveFilters && (
                <Button size="sm" variant="ghost" onClick={clearFilters}>
                  Clear
                </Button>
              )}

              <div
                role="group"
                aria-label="Library view"
                className="ml-auto inline-flex shrink-0 items-center rounded-lg bg-bg-surface p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setLibraryView('grouped')}
                  aria-pressed={grouped}
                  className={`h-8 rounded-md px-2.5 text-xs font-medium transition-colors ${
                    grouped
                      ? 'bg-bg-hover text-text-primary'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Courses
                </button>
                <button
                  type="button"
                  onClick={() => setLibraryView('flat')}
                  aria-pressed={!grouped}
                  className={`h-8 rounded-md px-2.5 text-xs font-medium transition-colors ${
                    !grouped
                      ? 'bg-bg-hover text-text-primary'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Topics
                </button>
              </div>
            </div>
          )}

          {libraryError && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
              <span>
                {libraryError instanceof Error ? libraryError.message : 'Unable to load library.'}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void (grouped ? allCoursesQuery.refetch() : allPlaylistsQuery.refetch())
                }
              >
                Retry
              </Button>
            </div>
          )}

          {libraryLoading && totalLibraryItems === 0 && (
            <div className="mt-6 grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
                <div key={index}>
                  <div className="aspect-video w-full animate-pulse rounded-xl bg-bg-surface" />
                  <div className="mt-2.5 h-4 w-4/5 animate-pulse rounded bg-bg-elevated" />
                  <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-bg-elevated" />
                </div>
              ))}
            </div>
          )}

          {!libraryLoading && !libraryError && totalLibraryItems === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              {folders.length === 0 ? (
                <FolderOpen className="h-6 w-6 text-text-muted" aria-hidden="true" />
              ) : (
                <Library className="h-6 w-6 text-text-muted" aria-hidden="true" />
              )}
              <h2 className="mt-3 text-lg font-semibold text-text-primary">
                {folders.length === 0 ? 'No lecture folders yet' : 'No courses indexed yet'}
              </h2>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-text-secondary">
                {folders.length === 0
                  ? 'Register a local folder of video lectures or select a Google Drive folder.'
                  : 'Folders are registered, but no video folders were found. Add lectures and rescan.'}
              </p>
              {folders.length === 0 ? (
                <Link
                  to="/settings"
                  className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-accent-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                >
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  Add lecture folder
                </Link>
              ) : (
                <Button size="md" variant="primary" onClick={handleRescan} disabled={isScanning} className="mt-5">
                  <RefreshCw
                    className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Rescan library
                </Button>
              )}
            </div>
          )}

          {!libraryLoading &&
            !libraryError &&
            totalLibraryItems > 0 &&
            visibleCount === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <p className="text-sm text-text-secondary">
                  No {grouped ? 'courses' : 'topics'} match these filters.
                </p>
                <Button size="sm" variant="secondary" onClick={clearFilters} className="mt-4">
                  Clear filters
                </Button>
              </div>
            )}

          {visibleCount > 0 && (
            <div className="mt-5 grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
