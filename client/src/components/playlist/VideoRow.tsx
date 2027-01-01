import { memo } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, Play } from 'lucide-react';
import type { PlaylistVideo } from '../../api/types';
import { formatTime } from '../../utils/format';

interface VideoRowProps {
  video: PlaylistVideo;
  isActive: boolean;
  linkSearch?: string;
  onToggleComplete?: (video: PlaylistVideo) => void;
  completing?: boolean;
}

export const VideoRow = memo(function VideoRow({
  video,
  isActive,
  linkSearch = '',
  onToggleComplete,
  completing = false,
}: VideoRowProps) {
  const progress = video.progress;
  const isCompleted = Boolean(progress?.isCompleted);
  const lastPosition = Math.max(0, progress?.lastPositionSec ?? 0);
  const percent =
    video.durationSec > 0
      ? Math.min(100, Math.max(0, (lastPosition / video.durationSec) * 100))
      : 0;

  return (
    <div
      className={`group flex items-center gap-1 rounded-lg transition-colors ${
        isActive
          ? 'bg-accent-primary/12 ring-1 ring-inset ring-accent-primary/35'
          : 'hover:bg-bg-hover'
      }`}
    >
      <Link
        to={`/watch/${video.id}${linkSearch}`}
        aria-current={isActive ? 'true' : undefined}
        className="flex min-w-0 flex-1 gap-2.5 px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
      >
        <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-bg-elevated sm:w-28">
          <img
            src={`/api/stream/thumb/${video.id}`}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
          {!isCompleted && percent > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/60">
              <div className="h-full bg-status-danger" style={{ width: `${percent}%` }} />
            </div>
          )}
          {isCompleted && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/60">
              <div className="h-full w-full bg-status-complete" />
            </div>
          )}
          {isActive && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/45">
              <Play className="h-5 w-5 text-white" fill="currentColor" aria-hidden="true" />
            </div>
          )}
          <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1 py-0.5 font-mono text-[10px] font-medium tabular-nums text-text-primary">
            {formatTime(video.durationSec)}
          </span>
        </div>

        <div className="min-w-0 flex-1 py-0.5">
          <div className="flex items-start gap-1.5">
            <p
              className={`min-w-0 flex-1 text-xs font-medium leading-snug line-clamp-2 ${
                isActive
                  ? 'text-accent-primary'
                  : 'text-text-primary group-hover:text-white'
              }`}
              title={video.title}
            >
              {video.title}
            </p>
            {isCompleted && (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-status-complete"
                aria-label="Completed"
              />
            )}
          </div>
          <p className="mt-1 text-[11px] text-text-muted">
            {isCompleted ? (
              'Completed'
            ) : lastPosition > 1 ? (
              <>
                Resume at{' '}
                <span className="font-mono tabular-nums">{formatTime(lastPosition)}</span>
              </>
            ) : (
              'Not started'
            )}
          </p>
        </div>
      </Link>

      {onToggleComplete && (
        <button
          type="button"
          disabled={completing}
          onClick={() => onToggleComplete(video)}
          title={isCompleted ? 'Mark as unwatched' : 'Mark as completed'}
          aria-label={isCompleted ? `Mark ${video.title} as unwatched` : `Mark ${video.title} as completed`}
          className={`mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-50 ${
            isCompleted
              ? 'text-status-complete hover:bg-status-complete/15'
              : 'text-text-muted hover:bg-bg-elevated hover:text-status-complete'
          }`}
        >
          {isCompleted ? (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Circle className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  );
});
