import { Link } from 'react-router-dom';
import { BookOpen, Cloud, Pencil, RefreshCw, WifiOff } from 'lucide-react';
import { useSyncDrivePlaylist } from '../../api/hooks';
import type { PlaylistSummary } from '../../api/types';
import { formatDurationShort, formatSpeed } from '../../utils/format';
import { DropdownMenu, type DropdownMenuItem } from '../ui/DropdownMenu';

interface PlaylistCardProps {
  playlist: PlaylistSummary;
  onEdit?: (playlist: PlaylistSummary) => void;
}

export function PlaylistCard({ playlist, onEdit }: PlaylistCardProps) {
  const syncDrivePlaylist = useSyncDrivePlaylist();
  const isDrive = playlist.sourceType === 'GDRIVE';
  const syncingThis = syncDrivePlaylist.isPending && syncDrivePlaylist.variables === playlist.id;
  const initial = (playlist.subject || playlist.title || 'P').charAt(0).toUpperCase();
  const isComplete = playlist.videoCount > 0 && playlist.progressPercent >= 100;
  const barColor = isComplete || playlist.progressPercent >= 92
    ? 'bg-status-complete'
    : 'bg-status-progress';
  const target = playlist.thumbnailVideoId ? `/watch/${playlist.thumbnailVideoId}` : null;

  const menuItems: DropdownMenuItem[] = [];
  if (isDrive) {
    menuItems.push({
      label: syncingThis ? 'Syncing...' : 'Sync folder',
      icon: RefreshCw,
      onSelect: () => syncDrivePlaylist.mutate(playlist.id),
      disabled: syncingThis,
    });
  }
  if (onEdit) {
    menuItems.push({
      label: 'Edit details',
      icon: Pencil,
      onSelect: () => onEdit(playlist),
    });
  }

  const remainingTitle = [
    `${formatDurationShort(playlist.remainingSec)} left at 1x`,
    `${formatDurationShort(playlist.remainingSec / 2)} at 2x`,
    `${formatSpeed(playlist.preferredSpeed)} · ${formatDurationShort(playlist.remainingAtSpeedSec)}`,
  ].join(' · ');

  return (
    <article className="group relative flex min-w-0 flex-col">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-bg-surface">
        {playlist.thumbnailVideoId && target ? (
          <Link
            to={target}
            aria-label={`Open ${playlist.title}`}
            className="absolute inset-0 block focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            <img
              src={`/api/stream/thumb/${playlist.thumbnailVideoId}`}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </Link>
        ) : (
          <Link
            to={target ?? '/courses'}
            aria-label={`Open ${playlist.title}`}
            className="flex h-full w-full items-center justify-center text-lg font-semibold text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            {initial || <BookOpen className="h-6 w-6" aria-hidden="true" />}
          </Link>
        )}

        <div className="pointer-events-none absolute left-2 top-2">
          {!playlist.isOnline ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-medium text-status-warning">
              <WifiOff className="h-3 w-3" aria-hidden="true" />
              Offline
            </span>
          ) : (
            isDrive && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-medium text-text-secondary"
                title="Google Drive playlist"
              >
                <Cloud className="h-3 w-3" aria-hidden="true" />
                Cloud
              </span>
            )
          )}
        </div>

        {playlist.videoCount > 0 && (
          <span
            className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-text-primary"
            title={remainingTitle}
          >
            {playlist.remainingSec <= 0
              ? 'Completed'
              : `${formatDurationShort(playlist.remainingSec)} left`}
          </span>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/50">
          <div
            className={`h-full ${barColor} transition-[width]`}
            style={{ width: `${Math.min(100, Math.max(0, playlist.progressPercent))}%` }}
          />
        </div>
      </div>

      {menuItems.length > 0 && (
        <div className="absolute right-2 top-2 z-20 rounded-lg bg-black/70 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          <DropdownMenu
            items={menuItems}
            ariaLabel={`Actions for ${playlist.title}`}
          />
        </div>
      )}

      <div className="mt-2.5 flex min-w-0 flex-1 flex-col">
        <h3
          className="text-[15px] font-medium leading-snug text-[#ECEEF2] line-clamp-2"
          title={playlist.title}
        >
          {target ? (
            <Link
              to={target}
              className="focus:outline-none focus-visible:underline"
            >
              {playlist.title}
            </Link>
          ) : (
            playlist.title
          )}
        </h3>

        <p
          className="mt-1 truncate text-xs text-text-secondary"
          title={`${playlist.examTag} · ${playlist.subject} · ${playlist.teacher}`}
        >
          {playlist.subject} · {playlist.teacher} · {playlist.videoCount}{' '}
          {playlist.videoCount === 1 ? 'lecture' : 'lectures'}
        </p>

        {isDrive &&
          syncDrivePlaylist.isError &&
          syncDrivePlaylist.variables === playlist.id && (
            <p className="mt-1 text-[11px] leading-snug text-status-warning">
              {syncDrivePlaylist.error instanceof Error
                ? syncDrivePlaylist.error.message
                : 'Unable to sync Drive folder.'}
            </p>
          )}
      </div>
    </article>
  );
}
