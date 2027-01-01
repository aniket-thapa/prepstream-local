import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Cloud,
  ExternalLink,
  FileText,
  Pencil,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import {
  useCourse,
  useSyncDriveRoot,
  useToggleComplete,
  useUpdateCourse,
} from '../api/hooks';
import type { CourseDetail, PlaylistDetail, PlaylistVideo } from '../api/types';
import { EditCourseModal } from '../components/course/EditCourseModal';
import { VideoRow } from '../components/playlist/VideoRow';
import { Button } from '../components/ui/Button';
import { DropdownMenu, type DropdownMenuItem } from '../components/ui/DropdownMenu';
import { Input } from '../components/ui/Input';
import { formatDurationShort } from '../utils/format';

function parentLabel(relativePath: string): string | null {
  const segments = relativePath.split(' / ').filter(Boolean);
  if (segments.length <= 1) {
    return null;
  }
  return segments.slice(0, -1).join(' › ');
}

export function CourseDetailPage() {
  const { courseKey } = useParams<{ courseKey: string }>();
  const navigate = useNavigate();
  const courseQuery = useCourse(courseKey);
  const course = courseQuery.data;
  const toggleComplete = useToggleComplete();
  const syncDriveRoot = useSyncDriveRoot();
  const updateCourse = useUpdateCourse();

  const [topicSearch, setTopicSearch] = useState('');
  const deferredTopicSearch = useDeferredValue(topicSearch);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [editOpen, setEditOpen] = useState(false);
  const initializedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!course) {
      return;
    }
    if (initializedKeyRef.current === course.courseKey) {
      return;
    }
    initializedKeyRef.current = course.courseKey;
    const lastVideoId = course.lastVideoId;
    const target =
      (lastVideoId
        ? course.topics.find((topic) =>
            topic.videos.some((video) => video.id === lastVideoId && !video.isMissing),
          )
        : undefined) ??
      course.topics.find((topic) => topic.videos.some((video) => !video.isMissing)) ??
      course.topics[0];
    setExpanded(new Set(target ? [target.id] : []));
  }, [course]);

  useEffect(() => {
    setTopicSearch('');
    setEditOpen(false);
  }, [courseKey]);

  const handleToggleComplete = useCallback(
    (video: PlaylistVideo) => {
      toggleComplete.mutate({
        videoId: video.id,
        isCompleted: !video.progress?.isCompleted,
      });
    },
    [toggleComplete],
  );

  const toggleTopic = (topicId: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(topicId)) {
        next.delete(topicId);
      } else {
        next.add(topicId);
      }
      return next;
    });
  };

  const filteredTopics = useMemo(() => {
    if (!course) {
      return [];
    }
    const query = deferredTopicSearch.trim().toLowerCase();
    if (!query) {
      return course.topics.map((topic, originalIndex) => ({
        topic,
        videos: topic.videos,
        originalIndex,
      }));
    }
    const result: Array<{
      topic: PlaylistDetail;
      videos: PlaylistVideo[];
      originalIndex: number;
    }> = [];
    course.topics.forEach((topic, originalIndex) => {
      const topicText = [topic.title, topic.relativePath, topic.courseTitle, topic.subject]
        .join(' ')
        .toLowerCase();
      const topicMatches = topicText.includes(query);
      const videos = topic.videos.filter(
        (video) =>
          video.title.toLowerCase().includes(query) ||
          video.fileName.toLowerCase().includes(query),
      );
      const docsMatch = topic.documents.some(
        (doc) =>
          doc.title.toLowerCase().includes(query) ||
          doc.fileName.toLowerCase().includes(query),
      );
      if (topicMatches || videos.length > 0 || docsMatch) {
        result.push({
          topic,
          videos: topicMatches || videos.length === 0 ? topic.videos : videos,
          originalIndex,
        });
      }
    });
    return result;
  }, [course, deferredTopicSearch]);

  useEffect(() => {
    if (!course || !deferredTopicSearch.trim()) {
      return;
    }
    const matchingIds = new Set<string>();
    const query = deferredTopicSearch.trim().toLowerCase();
    for (const topic of course.topics) {
      const topicText = [topic.title, topic.relativePath, topic.courseTitle, topic.subject]
        .join(' ')
        .toLowerCase();
      const videosMatch = topic.videos.some(
        (video) =>
          video.title.toLowerCase().includes(query) ||
          video.fileName.toLowerCase().includes(query),
      );
      const docsMatch = topic.documents.some(
        (doc) =>
          doc.title.toLowerCase().includes(query) ||
          doc.fileName.toLowerCase().includes(query),
      );
      if (topicText.includes(query) || videosMatch || docsMatch) {
        matchingIds.add(topic.id);
      }
    }
    setExpanded(matchingIds);
  }, [course, deferredTopicSearch]);

  if (courseQuery.isLoading) {
    return (
      <div>
        <div className="h-4 w-40 animate-pulse rounded bg-bg-elevated" />
        <div className="mt-4 h-8 w-2/3 animate-pulse rounded bg-bg-elevated" />
        <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-bg-elevated" />
        <div className="mt-5 h-1 w-full animate-pulse rounded-full bg-bg-elevated" />
        <div className="mt-6 space-y-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-14 animate-pulse border-b border-[var(--border-subtle)]" />
          ))}
        </div>
      </div>
    );
  }

  if (courseQuery.isError || !course) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <AlertTriangle className="h-6 w-6 text-status-warning" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-text-primary">Course unavailable</h1>
        <p className="mt-1.5 text-sm text-text-secondary">
          {courseQuery.error instanceof Error
            ? courseQuery.error.message
            : 'This course could not be found in your library.'}
        </p>
        <Link
          to="/courses"
          className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-accent-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Back to courses
        </Link>
      </div>
    );
  }

  const data: CourseDetail = course;
  const isDrive = data.sourceType === 'GDRIVE';
  const syncing = syncDriveRoot.isPending && syncDriveRoot.variables === data.rootFolderId;
  const pinPending =
    updateCourse.isPending &&
    updateCourse.variables?.courseKey === data.courseKey &&
    updateCourse.variables.payload.isPinned !== undefined;
  const playableVideos = data.topics
    .flatMap((topic) => topic.videos)
    .filter((video) => !video.isMissing);
  const lastPlayableVideo = data.lastVideoId
    ? playableVideos.find((video) => video.id === data.lastVideoId) ?? null
    : null;
  const resumeVideoId = lastPlayableVideo?.id ?? playableVideos[0]?.id ?? null;

  const handleResume = () => {
    if (resumeVideoId) {
      navigate(`/watch/${resumeVideoId}`);
    }
  };

  const barColor =
    data.totalVideos > 0 && data.progressPercent >= 92
      ? 'bg-status-complete'
      : 'bg-status-progress';

  const menuItems: DropdownMenuItem[] = [
    {
      label: 'Edit course',
      icon: Pencil,
      onSelect: () => setEditOpen(true),
    },
  ];
  if (isDrive) {
    menuItems.push({
      label: syncing ? 'Syncing...' : 'Sync folder',
      icon: RefreshCw,
      onSelect: () => syncDriveRoot.mutate(data.rootFolderId),
      disabled: syncing,
    });
  }
  menuItems.push({
    label: data.isPinned ? 'Unpin course' : 'Pin course',
    icon: data.isPinned ? PinOff : Pin,
    onSelect: () =>
      updateCourse.mutate({
        courseKey: data.courseKey,
        payload: { isPinned: !data.isPinned },
      }),
    disabled: pinPending,
  });

  return (
    <div>
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-xs text-text-secondary"
      >
        <Link to="/courses" className="transition-colors hover:text-text-primary">
          Courses
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
        <span className="truncate text-text-primary">{data.title}</span>
      </nav>

      <header className="mt-3">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-[-0.015em] text-text-primary">
                {data.title}
              </h1>
              {!data.isOnline ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-status-warning">
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Offline
                </span>
              ) : (
                isDrive && (
                  <span
                    className="inline-flex items-center gap-1 text-xs text-text-secondary"
                    title="Google Drive course"
                  >
                    <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                    Cloud
                  </span>
                )
              )}
            </div>

            <p className="mt-1.5 text-sm text-text-secondary">
              {data.examTag} · {data.subject} · {data.teacher} ·{' '}
              <span className="font-mono tabular-nums">
                {data.completedVideos}/{data.totalVideos} completed
              </span>{' '}
              ·{' '}
              <span className="font-mono tabular-nums">
                {formatDurationShort(data.remainingDurationSec)} left at 1x (
                {formatDurationShort(data.remainingAt2xSec)} at 2x)
              </span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button variant="primary" onClick={handleResume} disabled={!resumeVideoId}>
              <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
              Resume course
            </Button>
            <DropdownMenu items={menuItems} ariaLabel={`Actions for ${data.title}`} />
          </div>
        </div>

        <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-bg-elevated">
          <div
            className={`h-full transition-[width] ${barColor}`}
            style={{ width: `${Math.min(100, Math.max(0, data.progressPercent))}%` }}
          />
        </div>

        {syncDriveRoot.isError && (
          <p className="mt-2 text-xs text-status-warning">
            {syncDriveRoot.error instanceof Error
              ? syncDriveRoot.error.message
              : 'Unable to sync Drive folder.'}
          </p>
        )}
      </header>

      <div className="relative mt-6 max-w-xl">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
          aria-hidden="true"
        />
        <Input
          value={topicSearch}
          onChange={(event) => setTopicSearch(event.target.value)}
          placeholder="Filter topics or lectures"
          aria-label="Filter topics or lectures inside this course"
          className="pl-8 pr-8 text-sm"
        />
        {topicSearch && (
          <button
            type="button"
            onClick={() => setTopicSearch('')}
            aria-label="Clear topic filter"
            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {filteredTopics.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 text-center">
          <p className="text-sm text-text-secondary">No topics or lectures match.</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setTopicSearch('')}
            className="mt-4"
          >
            Clear filter
          </Button>
        </div>
      ) : (
        <section aria-label="Course topics" className="mt-3">
          {filteredTopics.map(({ topic, videos, originalIndex }) => {
            const isOpen = expanded.has(topic.id);
            const fullTopicVideos = topic.videos;
            const completed = fullTopicVideos.filter(
              (video) => video.progress?.isCompleted,
            ).length;
            const fullTotal = fullTopicVideos.length || topic.videoCount;
            const percent =
              fullTotal > 0 ? Math.round((completed / fullTotal) * 100) : 0;
            const parent = parentLabel(topic.relativePath);
            const topicNumber = String(originalIndex + 1).padStart(2, '0');
            const docs =
              deferredTopicSearch.trim().length > 0
                ? topic.documents.filter(
                    (doc) =>
                      topic.title.toLowerCase().includes(deferredTopicSearch.trim().toLowerCase()) ||
                      doc.title.toLowerCase().includes(deferredTopicSearch.trim().toLowerCase()) ||
                      doc.fileName.toLowerCase().includes(deferredTopicSearch.trim().toLowerCase()),
                  )
                : topic.documents;
            return (
              <article
                key={topic.id}
                className="border-b border-[var(--border-subtle)] last:border-b-0"
              >
                <button
                  type="button"
                  onClick={() => toggleTopic(topic.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 py-3 text-left transition-colors hover:bg-bg-surface/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary"
                >
                  <span className="w-6 shrink-0 font-mono text-[11px] tabular-nums text-text-muted">
                    {topicNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    {parent && (
                      <p className="truncate text-[11px] text-text-muted">{parent}</p>
                    )}
                    <p
                      className="truncate text-sm font-medium text-text-primary"
                      title={topic.title}
                    >
                      {topic.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-text-secondary">
                      <span className="font-mono tabular-nums">
                        {completed}/{fullTotal}
                      </span>
                      <span className="h-1 w-16 overflow-hidden rounded-full bg-bg-elevated">
                        <span
                          className={`block h-full ${
                            percent >= 100 ? 'bg-status-complete' : 'bg-status-progress'
                          }`}
                          style={{ width: `${Math.min(100, percent)}%` }}
                        />
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatDurationShort(topic.remainingSec)} left
                      </span>
                      {topic.documents.length > 0 && (
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <FileText className="h-3 w-3" aria-hidden="true" />
                          {topic.documents.length} PDF
                        </span>
                      )}
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-text-secondary"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-text-secondary"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {isOpen && (
                  <div className="pb-3 pl-9 pr-1">
                    {videos.length === 0 ? (
                      <p className="py-3 text-xs text-text-muted">
                        No lectures match this filter.
                      </p>
                    ) : (
                      <div className="space-y-0.5">
                        {videos.map((video) => (
                          <VideoRow
                            key={video.id}
                            video={video}
                            isActive={false}
                            onToggleComplete={handleToggleComplete}
                            completing={
                              toggleComplete.isPending &&
                              toggleComplete.variables?.videoId === video.id
                            }
                          />
                        ))}
                      </div>
                    )}

                    {docs.length > 0 && (
                      <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
                        <p className="px-3 text-xs font-medium text-text-secondary">Materials</p>
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5 px-3">
                          {docs.map((doc) => (
                            <a
                              key={doc.id}
                              href={`/api/stream/doc/${encodeURIComponent(doc.id)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex max-w-full items-center gap-1.5 text-xs text-text-secondary transition-colors hover:text-text-primary"
                            >
                              <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{doc.title}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      <EditCourseModal course={editOpen ? data : null} onClose={() => setEditOpen(false)} />
    </div>
  );
}
