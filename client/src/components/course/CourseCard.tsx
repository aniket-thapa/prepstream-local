import { Link } from 'react-router-dom';
import {
  BookOpen,
  Cloud,
  HardDrive,
  Loader2,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { useSyncDriveRoot, useUpdateCourse } from '../../api/hooks';
import type { CourseSummary } from '../../api/types';
import { formatDurationShort } from '../../utils/format';
import { RemainingTimeBadge } from '../playlist/RemainingTimeBadge';

interface CourseCardProps {
  course: CourseSummary;
  onEdit?: (course: CourseSummary) => void;
}

export function CourseCard({ course, onEdit }: CourseCardProps) {
  const syncDriveRoot = useSyncDriveRoot();
  const updateCourse = useUpdateCourse();
  const isDrive = course.sourceType === 'GDRIVE';
  const syncingThis = syncDriveRoot.isPending && syncDriveRoot.variables === course.rootFolderId;
  const pinPending =
    updateCourse.isPending &&
    updateCourse.variables?.courseKey === course.courseKey &&
    updateCourse.variables.payload.isPinned !== undefined;
  const initial = (course.title || course.subject || 'C').charAt(0).toUpperCase();
  const isComplete = course.totalVideos > 0 && course.progressPercent >= 100;
  const barColor =
    isComplete || course.progressPercent >= 92
      ? 'bg-status-complete'
      : 'bg-status-danger';

  const handleTogglePin = () => {
    updateCourse.mutate({
      courseKey: course.courseKey,
      payload: { isPinned: !course.isPinned },
    });
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface transition-colors hover:border-bg-hover">
      <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_30%_25%,var(--bg-hover),var(--bg-elevated)_55%,var(--bg-base))]">
        {course.coverThumbnailVideoId ? (
          <Link
            to={`/courses/${encodeURIComponent(course.courseKey)}`}
            aria-label={`Open ${course.title}`}
            className="group/cover absolute inset-0 block"
          >
            <img
              src={`/api/stream/thumb/${course.coverThumbnailVideoId}`}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover/cover:scale-[1.03]"
            />
            <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/5 to-black/20" />
          </Link>
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-border-subtle bg-bg-elevated/80 font-mono text-xl font-semibold text-text-secondary">
            {initial || <BookOpen className="h-6 w-6" aria-hidden="true" />}
          </div>
        )}

        <div className="absolute left-2 top-2 flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full border bg-black/70 px-2 py-0.5 text-[10px] font-medium ${
              isDrive
                ? 'border-accent-primary/40 text-accent-primary'
                : 'border-border-subtle text-text-secondary'
            }`}
            title={isDrive ? 'Google Drive course' : 'Local course'}
          >
            {isDrive ? (
              <Cloud className="h-3 w-3" aria-hidden="true" />
            ) : (
              <HardDrive className="h-3 w-3" aria-hidden="true" />
            )}
            {isDrive ? 'Cloud' : 'Local'}
          </span>
          {!course.isOnline && (
            <span className="inline-flex items-center gap-1 rounded-full border border-status-warning/40 bg-black/70 px-2 py-0.5 text-[10px] font-medium text-status-warning">
              <WifiOff className="h-3 w-3" aria-hidden="true" />
              Drive Offline
            </span>
          )}
          {course.isPinned && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-black/70 px-1.5 py-0.5 text-[10px] text-text-secondary"
              title="Pinned course"
            >
              <Pin className="h-3 w-3" aria-hidden="true" />
            </span>
          )}
        </div>

        {course.totalVideos > 0 && (
          <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-text-primary">
            {formatDurationShort(course.totalDurationSec)}
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/50">
          <div
            className={`h-full ${barColor} transition-[width]`}
            style={{ width: `${Math.min(100, Math.max(0, course.progressPercent))}%` }}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        <div className="flex items-start gap-2">
          <h3
            className="min-w-0 flex-1 text-sm font-semibold leading-snug text-text-primary line-clamp-2"
            title={course.title}
          >
            <Link
              to={`/courses/${encodeURIComponent(course.courseKey)}`}
              className="transition-colors hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              {course.title}
            </Link>
          </h3>
          {isDrive && (
            <button
              type="button"
              onClick={() => syncDriveRoot.mutate(course.rootFolderId)}
              disabled={syncingThis}
              aria-label={`Sync folder for ${course.title}`}
              title="Sync Folder"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-hover hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncingThis ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
          <button
            type="button"
            onClick={handleTogglePin}
            disabled={pinPending}
            aria-label={course.isPinned ? `Unpin ${course.title}` : `Pin ${course.title}`}
            title={course.isPinned ? 'Unpin course' : 'Pin course'}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary disabled:opacity-60 ${
              course.isPinned
                ? 'text-accent-primary'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            {pinPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : course.isPinned ? (
              <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(course)}
              aria-label={`Edit course ${course.title}`}
              title="Edit Course"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium text-text-secondary">
            {course.examTag}
          </span>
          <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium text-text-secondary">
            {course.subject}
          </span>
          <span className="truncate text-[11px] text-text-muted">{course.teacher}</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-text-secondary">
          <span className="font-mono tabular-nums">
            {course.topicCount} {course.topicCount === 1 ? 'Topic' : 'Topics'} •{' '}
            {course.totalVideos} {course.totalVideos === 1 ? 'Lecture' : 'Lectures'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-text-secondary">
          <span className="font-mono tabular-nums">
            {course.completedVideos} / {course.totalVideos} completed
          </span>
          <span className="text-border-subtle" aria-hidden="true">
            •
          </span>
          <span className="font-mono tabular-nums">{course.progressPercent}%</span>
        </div>

        {isDrive &&
          syncDriveRoot.isError &&
          syncDriveRoot.variables === course.rootFolderId && (
            <p className="text-[11px] leading-snug text-status-warning">
              {syncDriveRoot.error instanceof Error
                ? syncDriveRoot.error.message
                : 'Unable to sync Drive folder.'}
            </p>
          )}

        <div className="mt-auto pt-0.5">
          {course.totalVideos > 0 ? (
            <RemainingTimeBadge
              remainingSec={course.remainingDurationSec}
              preferredSpeed={course.preferredSpeed}
            />
          ) : (
            <span className="text-[11px] text-text-muted">No lectures indexed yet</span>
          )}
        </div>
      </div>
    </article>
  );
}
