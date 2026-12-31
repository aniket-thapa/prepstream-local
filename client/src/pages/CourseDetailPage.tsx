import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Cloud,
  ExternalLink,
  FileText,
  HardDrive,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import { useCourse, useSyncDriveRoot, useToggleComplete } from '../api/hooks';
import type { CourseDetail, PlaylistDetail, PlaylistVideo } from '../api/types';
import { EditCourseModal } from '../components/course/EditCourseModal';
import { RemainingTimeBadge } from '../components/playlist/RemainingTimeBadge';
import { VideoRow } from '../components/playlist/VideoRow';
import { formatDurationShort, formatSpeed } from '../utils/format';

function parentLabel(relativePath: string): string | null {
  const segments = relativePath.split(' / ').filter(Boolean);
  if (segments.length <= 1) {
    return null;
  }
  return segments.slice(0, -1).join(' / ');
}

export function CourseDetailPage() {
  const { courseKey } = useParams<{ courseKey: string }>();
  const navigate = useNavigate();
  const courseQuery = useCourse(courseKey);
  const course = courseQuery.data;
  const toggleComplete = useToggleComplete();
  const syncDriveRoot = useSyncDriveRoot();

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
      <div className="mx-auto max-w-6xl">
        <div className="h-44 animate-pulse rounded-xl bg-bg-surface" />
        <div className="mt-5 h-12 animate-pulse rounded-xl bg-bg-surface" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-xl bg-bg-surface" />
          ))}
        </div>
      </div>
    );
  }

  if (courseQuery.isError || !course) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center justify-center rounded-xl border border-border-subtle bg-bg-surface px-6 py-16 text-center">
        <AlertTriangle className="h-8 w-8 text-status-warning" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-text-primary">Course unavailable</h1>
        <p className="mt-1.5 text-sm text-text-secondary">
          {courseQuery.error instanceof Error
            ? courseQuery.error.message
            : 'This course could not be found in your library.'}
        </p>
        <Link
          to="/courses"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Back to Courses
        </Link>
      </div>
    );
  }

  const data: CourseDetail = course;
  const isDrive = data.sourceType === 'GDRIVE';
  const syncing = syncDriveRoot.isPending && syncDriveRoot.variables === data.rootFolderId;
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
    data.totalVideos > 0 && data.progressPercent >= 100
      ? 'bg-status-complete'
      : data.progressPercent >= 92
        ? 'bg-status-complete'
        : 'bg-status-danger';

  return (
    <div className="mx-auto max-w-6xl">
      <nav
        aria-label="Breadcrumb"
        className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-text-secondary"
      >
        <Link to="/courses" className="transition-colors hover:text-text-primary">
          Courses
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
        <span className="truncate font-medium text-text-primary">{data.title}</span>
      </nav>

      <header className="rounded-xl border border-border-subtle bg-bg-surface p-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  isDrive
                    ? 'border-accent-primary/30 bg-accent-primary/10 text-accent-primary'
                    : 'border-border-subtle bg-bg-elevated text-text-secondary'
                }`}
              >
                {isDrive ? (
                  <Cloud className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <HardDrive className="h-3 w-3" aria-hidden="true" />
                )}
                {isDrive ? 'Cloud' : 'Local'}
              </span>
              {!data.isOnline && (
                <span className="inline-flex items-center gap-1 rounded-full border border-status-warning/40 bg-status-warning/10 px-2 py-0.5 text-[10px] font-medium text-status-warning">
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                  Drive Offline
                </span>
              )}
              <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium text-text-secondary">
                {data.examTag}
              </span>
              <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium text-text-secondary">
                {data.subject}
              </span>
              <span className="text-[11px] text-text-muted">{data.teacher}</span>
            </div>

            <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-text-primary">
              {data.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-text-secondary">
              <span className="font-mono tabular-nums">
                {data.completedVideos} / {data.totalVideos} lectures • {data.progressPercent}%
              </span>
              <span className="text-border-subtle" aria-hidden="true">
                •
              </span>
              <span className="font-mono tabular-nums">
                {data.topicCount} {data.topicCount === 1 ? 'Topic' : 'Topics'}
              </span>
              <span className="text-border-subtle" aria-hidden="true">
                •
              </span>
              <span className="font-mono tabular-nums">
                {formatDurationShort(data.totalDurationSec)} total
              </span>
              {data.documentCount > 0 && (
                <>
                  <span className="text-border-subtle" aria-hidden="true">
                    •
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    {data.documentCount} PDFs
                  </span>
                </>
              )}
            </div>

            <div className="mt-3 h-2 max-w-xl overflow-hidden rounded-full bg-bg-elevated">
              <div
                className={`h-full transition-[width] ${barColor}`}
                style={{ width: `${Math.min(100, Math.max(0, data.progressPercent))}%` }}
              />
            </div>

            <div className="mt-3">
              <RemainingTimeBadge
                remainingSec={data.remainingDurationSec}
                preferredSpeed={data.preferredSpeed}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            <button
              type="button"
              onClick={handleResume}
              disabled={!resumeVideoId}
              className="inline-flex items-center gap-2 rounded-lg bg-accent-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
              Resume Course
            </button>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-2.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-hover"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit Course
            </button>
            {isDrive && (
              <button
                type="button"
                onClick={() => syncDriveRoot.mutate(data.rootFolderId)}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-2.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-hover disabled:opacity-60"
              >
                {syncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Sync Folder
              </button>
            )}
          </div>
        </div>

        {syncDriveRoot.isError && (
          <p className="mt-3 text-xs text-status-warning">
            {syncDriveRoot.error instanceof Error
              ? syncDriveRoot.error.message
              : 'Unable to sync Drive folder.'}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4 text-[11px] text-text-secondary">
          <span className="font-mono tabular-nums">
            {data.completedVideos} / {data.totalVideos} lectures • {data.progressPercent}%
          </span>
          <span className="rounded-full border border-accent-primary/30 bg-accent-primary/10 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-accent-primary">
            {formatSpeed(data.preferredSpeed)}
          </span>
          <span className="font-mono tabular-nums text-text-muted">
            {formatDurationShort(data.remainingDurationSec / data.preferredSpeed)} left at active
            speed
          </span>
        </div>
      </header>

      <div className="relative mt-5">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
          aria-hidden="true"
        />
        <input
          type="text"
          value={topicSearch}
          onChange={(event) => setTopicSearch(event.target.value)}
          placeholder="Filter topics or lectures inside this course..."
          aria-label="Filter topics or lectures inside this course"
          className="h-10 w-full rounded-lg border border-border-subtle bg-bg-surface pl-9 pr-9 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
        />
        {topicSearch && (
          <button
            type="button"
            onClick={() => setTopicSearch('')}
            aria-label="Clear topic filter"
            className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {filteredTopics.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-surface px-6 py-12 text-center">
          <Search className="h-7 w-7 text-text-muted" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-text-primary">
            No topics or lectures match
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            Try a different topic name or lecture title.
          </p>
          <button
            type="button"
            onClick={() => setTopicSearch('')}
            className="mt-4 rounded-lg border border-border-subtle bg-bg-elevated px-3.5 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-hover"
          >
            Clear Filter
          </button>
        </div>
      ) : (
        <section aria-label="Course topics" className="mt-4 space-y-3">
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
                className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
              >
                <button
                  type="button"
                  onClick={() => toggleTopic(topic.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-bg-elevated/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-bg-elevated font-mono text-[11px] font-semibold tabular-nums text-text-secondary">
                    {topicNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    {parent && (
                      <p className="truncate text-[11px] text-text-muted">{parent} ›</p>
                    )}
                    <p
                      className="truncate text-sm font-semibold text-text-primary"
                      title={topic.title}
                    >
                      {topic.title}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-text-secondary">
                      <span className="font-mono tabular-nums">
                        {completed} / {fullTotal}
                      </span>
                      <span className="h-1 w-20 overflow-hidden rounded-full bg-bg-elevated">
                        <span
                          className={`block h-full ${
                            percent >= 100 ? 'bg-status-complete' : 'bg-status-danger'
                          }`}
                          style={{ width: `${Math.min(100, percent)}%` }}
                        />
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatDurationShort(topic.remainingSec)} left
                      </span>
                      {topic.documents.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-text-secondary">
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
                  <div className="border-t border-border-subtle p-2.5">
                    {videos.length === 0 ? (
                      <p className="px-2 py-4 text-center text-xs text-text-muted">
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
                      <div className="mt-2.5 border-t border-border-subtle pt-2.5">
                        <p className="px-2 text-[10px] font-medium uppercase tracking-wider text-text-muted">
                          PDF Materials
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 px-2 pb-1">
                          {docs.map((doc) => (
                            <a
                              key={doc.id}
                              href={`/api/stream/doc/${encodeURIComponent(doc.id)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border-subtle bg-bg-elevated px-2.5 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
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
