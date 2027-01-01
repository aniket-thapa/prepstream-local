import { Link } from 'react-router-dom';
import {
  BookOpen,
  Cloud,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { useSyncDriveRoot, useUpdateCourse } from '../../api/hooks';
import type { CourseSummary } from '../../api/types';
import { formatDurationShort, formatSpeed } from '../../utils/format';
import { DropdownMenu, type DropdownMenuItem } from '../ui/DropdownMenu';

interface CourseCardProps {
  course: CourseSummary;
  onEdit?: (course: CourseSummary) => void;
}

export function CourseCard({ course, onEdit }: CourseCardProps) {
  const syncDriveRoot = useSyncDriveRoot();
  const updateCourse = useUpdateCourse();
  const isDrive = course.sourceType === 'GDRIVE';
  const syncingThis = syncDriveRoot.isPending && syncDriveRoot.variables === course.rootFolderId;
  const initial = (course.title || course.subject || 'C').charAt(0).toUpperCase();
  const isComplete = course.totalVideos > 0 && course.progressPercent >= 100;
  const barColor = isComplete || course.progressPercent >= 92
    ? 'bg-status-complete'
    : 'bg-status-progress';

  const handleTogglePin = () => {
    updateCourse.mutate({
      courseKey: course.courseKey,
      payload: { isPinned: !course.isPinned },
    });
  };

  const menuItems: DropdownMenuItem[] = [];
  if (isDrive) {
    menuItems.push({
      label: syncingThis ? 'Syncing...' : 'Sync folder',
      icon: RefreshCw,
      onSelect: () => syncDriveRoot.mutate(course.rootFolderId),
      disabled: syncingThis,
    });
  }
  menuItems.push({
    label: course.isPinned ? 'Unpin course' : 'Pin course',
    icon: course.isPinned ? PinOff : Pin,
    onSelect: handleTogglePin,
    disabled: updateCourse.isPending,
  });
  if (onEdit) {
    menuItems.push({
      label: 'Edit course',
      icon: Pencil,
      onSelect: () => onEdit(course),
    });
  }

  const remainingTitle = [
    `${formatDurationShort(course.remainingDurationSec)} left at 1x`,
    `${formatDurationShort(course.remainingAt2xSec)} at 2x`,
    `${formatSpeed(course.preferredSpeed)} · ${formatDurationShort(course.remainingAtSpeedSec)}`,
  ].join(' · ');

  return (
    <article className="group relative flex min-w-0 flex-col">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-bg-surface">
        {course.coverThumbnailVideoId ? (
          <Link
            to={`/courses/${encodeURIComponent(course.courseKey)}`}
            aria-label={`Open ${course.title}`}
            className="absolute inset-0 block focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            <img
              src={`/api/stream/thumb/${course.coverThumbnailVideoId}`}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </Link>
        ) : (
          <Link
            to={`/courses/${encodeURIComponent(course.courseKey)}`}
            aria-label={`Open ${course.title}`}
            className="flex h-full w-full items-center justify-center text-lg font-semibold text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            {initial || <BookOpen className="h-6 w-6" aria-hidden="true" />}
          </Link>
        )}

        <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5">
          {!course.isOnline ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-medium text-status-warning">
              <WifiOff className="h-3 w-3" aria-hidden="true" />
              Offline
            </span>
          ) : (
            isDrive && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-medium text-text-secondary"
                title="Google Drive course"
              >
                <Cloud className="h-3 w-3" aria-hidden="true" />
                Cloud
              </span>
            )
          )}
        </div>

        {course.totalVideos > 0 && (
          <span
            className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-text-primary"
            title={remainingTitle}
          >
            {course.remainingDurationSec <= 0
              ? 'Completed'
              : `${formatDurationShort(course.remainingDurationSec)} left`}
          </span>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/50">
          <div
            className={`h-full ${barColor} transition-[width]`}
            style={{ width: `${Math.min(100, Math.max(0, course.progressPercent))}%` }}
          />
        </div>
      </div>

      <div className="absolute right-2 top-2 z-20 rounded-lg bg-black/70 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <DropdownMenu
          items={menuItems}
          ariaLabel={`Actions for ${course.title}`}
        />
      </div>

      <div className="mt-2.5 flex min-w-0 flex-1 flex-col">
        <h3
          className="text-[15px] font-medium leading-snug text-[#ECEEF2] line-clamp-2"
          title={course.title}
        >
          <Link
            to={`/courses/${encodeURIComponent(course.courseKey)}`}
            className="focus:outline-none focus-visible:underline"
          >
            {course.title}
          </Link>
        </h3>

        <p
          className="mt-1 truncate text-xs text-text-secondary"
          title={`${course.examTag} · ${course.subject} · ${course.teacher}`}
        >
          {course.subject || course.examTag} · {course.topicCount}{' '}
          {course.topicCount === 1 ? 'topic' : 'topics'} · {course.totalVideos}{' '}
          {course.totalVideos === 1 ? 'lecture' : 'lectures'}
        </p>

        {isDrive &&
          syncDriveRoot.isError &&
          syncDriveRoot.variables === course.rootFolderId && (
            <p className="mt-1 text-[11px] leading-snug text-status-warning">
              {syncDriveRoot.error instanceof Error
                ? syncDriveRoot.error.message
                : 'Unable to sync Drive folder.'}
            </p>
          )}
      </div>
    </article>
  );
}
