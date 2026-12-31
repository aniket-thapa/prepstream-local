import { Link } from 'react-router-dom';
import { BookOpen, Cloud, Loader2, Pencil, Pin, RefreshCw, WifiOff } from 'lucide-react';
import { useSyncDrivePlaylist } from '../../api/hooks';
import type { PlaylistSummary } from '../../api/types';
import { formatDurationShort } from '../../utils/format';
import { RemainingTimeBadge } from './RemainingTimeBadge';

interface PlaylistCardProps {
  playlist: PlaylistSummary;
  onEdit?: (playlist: PlaylistSummary) => void;
}

export function PlaylistCard({ playlist, onEdit }: PlaylistCardProps) {
  const syncDrivePlaylist = useSyncDrivePlaylist();
  const isDrive = playlist.sourceType === 'GDRIVE';
  const syncingThis = syncDrivePlaylist.isPending && syncDrivePlaylist.variables === playlist.id;
  const initial = (playlist.subject || playlist.title || 'P').charAt(0).toUpperCase();
  const isComplete =
    playlist.videoCount > 0 && playlist.progressPercent >= 100;
  const barColor =
    isComplete || playlist.progressPercent >= 92
      ? 'bg-status-complete'
      : 'bg-status-danger';

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface transition-colors hover:border-bg-hover">
      <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_30%_25%,var(--bg-hover),var(--bg-elevated)_55%,var(--bg-base))]">
        {playlist.thumbnailVideoId ? (
          <Link
            to={`/watch/${playlist.thumbnailVideoId}`}
            aria-label={`Open ${playlist.title}`}
            className="group/cover absolute inset-0 block"
          >
            <img
              src={`/api/stream/thumb/${playlist.thumbnailVideoId}`}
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
          {isDrive && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-accent-primary/40 bg-black/70 px-2 py-0.5 text-[10px] font-medium text-accent-primary"
              title="Google Drive playlist"
            >
              <Cloud className="h-3 w-3" aria-hidden="true" />
              Cloud
            </span>
          )}
          {!playlist.isOnline && (
            <span className="inline-flex items-center gap-1 rounded-full border border-status-warning/40 bg-black/70 px-2 py-0.5 text-[10px] font-medium text-status-warning">
              <WifiOff className="h-3 w-3" aria-hidden="true" />
              Drive Offline
            </span>
          )}
          {playlist.isPinned && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-black/70 px-1.5 py-0.5 text-[10px] text-text-secondary"
              title="Pinned playlist"
            >
              <Pin className="h-3 w-3" aria-hidden="true" />
            </span>
          )}
        </div>

        {playlist.videoCount > 0 && (
          <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-text-primary">
            {formatDurationShort(playlist.totalDurationSec)}
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/50">
          <div
            className={`h-full ${barColor} transition-[width]`}
            style={{ width: `${Math.min(100, Math.max(0, playlist.progressPercent))}%` }}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        <div className="flex items-start gap-2">
          <h3
            className="min-w-0 flex-1 text-sm font-semibold leading-snug text-text-primary line-clamp-2"
            title={playlist.title}
          >
            {playlist.thumbnailVideoId ? (
              <Link
                to={`/watch/${playlist.thumbnailVideoId}`}
                className="transition-colors hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
              >
                {playlist.title}
              </Link>
            ) : (
              playlist.title
            )}
          </h3>
          {isDrive && (
            <button
              type="button"
              onClick={() => syncDrivePlaylist.mutate(playlist.id)}
              disabled={syncingThis}
              aria-label={`Sync folder for ${playlist.title}`}
              title="Sync Folder"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-hover hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncingThis ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(playlist)}
              aria-label={`Edit metadata for ${playlist.title}`}
              title="Edit metadata"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium text-text-secondary">
            {playlist.examTag}
          </span>
          <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium text-text-secondary">
            {playlist.subject}
          </span>
          <span className="truncate text-[11px] text-text-muted">{playlist.teacher}</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-text-secondary">
          <span className="font-mono tabular-nums">
            {playlist.completedCount} / {playlist.videoCount} lectures
          </span>
          <span className="text-border-subtle" aria-hidden="true">
            •
          </span>
          <span className="font-mono tabular-nums">{playlist.progressPercent}%</span>
        </div>

        {isDrive && syncDrivePlaylist.isError && syncDrivePlaylist.variables === playlist.id && (
          <p className="text-[11px] leading-snug text-status-warning">
            {syncDrivePlaylist.error instanceof Error
              ? syncDrivePlaylist.error.message
              : 'Unable to sync Drive folder.'}
          </p>
        )}

        <div className="mt-auto pt-0.5">
          {playlist.videoCount > 0 ? (
            <RemainingTimeBadge
              remainingSec={playlist.remainingSec}
              preferredSpeed={playlist.preferredSpeed}
            />
          ) : (
            <span className="text-[11px] text-text-muted">No videos indexed yet</span>
          )}
        </div>
      </div>
    </article>
  );
}
