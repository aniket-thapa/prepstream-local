import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Cloud, ListVideo, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { useSyncDrivePlaylist, useToggleComplete } from '../../api/hooks';
import type { CustomPlaylistDto, PlaylistDetail, PlaylistVideo } from '../../api/types';
import { formatSpeed } from '../../utils/format';
import { RemainingTimeBadge } from './RemainingTimeBadge';
import { VideoRow } from './VideoRow';

interface PlaylistQueuePanelProps {
  playlist: PlaylistDetail;
  currentVideoId: string;
  activeSpeed: number;
  customPlaylist?: CustomPlaylistDto | null;
}

export function PlaylistQueuePanel({
  playlist,
  currentVideoId,
  activeSpeed,
  customPlaylist = null,
}: PlaylistQueuePanelProps) {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const listRef = useRef<HTMLDivElement>(null);
  const activeRowRef = useRef<HTMLDivElement>(null);
  const toggleComplete = useToggleComplete();
  const syncDrivePlaylist = useSyncDrivePlaylist();
  const isDrive = !customPlaylist && playlist.sourceType === 'GDRIVE';

  const customVideos = useMemo<PlaylistVideo[]>(() => {
    if (!customPlaylist) {
      return [];
    }
    return customPlaylist.items
      .filter((item) => !item.video.isMissing)
      .map((item) => ({
        id: item.videoId,
        playlistId: item.video.playlistId,
        sourceType: 'LOCAL',
        title: item.video.title,
        fileName: item.video.fileName,
        fileSizeBytes: 0,
        durationSec: item.video.durationSec,
        width: null,
        height: null,
        videoCodec: null,
        audioCodec: null,
        containerFormat: null,
        isBrowserCompatible: item.video.isBrowserCompatible,
        thumbnailPath: item.video.thumbnailPath,
        sortOrder: item.sortOrder,
        isMissing: item.video.isMissing,
        createdAt: item.addedAt,
        updatedAt: item.addedAt,
        progress: item.video.progress,
        noteCount: 0,
      }));
  }, [customPlaylist]);

  const videos = customPlaylist ? customVideos : playlist.videos;
  const queueTitle = customPlaylist ? customPlaylist.title : playlist.title;
  const linkSearch = customPlaylist
    ? `?customPlaylist=${encodeURIComponent(customPlaylist.id)}`
    : '';
  const queueMeta = customPlaylist
    ? `${videos.length} ${videos.length === 1 ? 'lecture' : 'lectures'} · Virtual playlist`
    : `${playlist.subject} · ${playlist.teacher}`;

  const handleToggleComplete = useCallback(
    (video: PlaylistVideo) => {
      toggleComplete.mutate({
        videoId: video.id,
        isCompleted: !video.progress?.isCompleted,
      });
    },
    [toggleComplete],
  );

  const completedCount = useMemo(
    () => videos.filter((video) => video.progress?.isCompleted).length,
    [videos],
  );

  const remainingSec = useMemo(
    () =>
      videos.reduce((sum, video) => {
        if (video.progress?.isCompleted) {
          return sum;
        }
        const duration = Math.max(0, video.durationSec);
        const lastPosition = Math.min(Math.max(0, video.progress?.lastPositionSec ?? 0), duration);
        return sum + Math.max(0, duration - lastPosition);
      }, 0),
    [videos],
  );

  const progressPercent =
    videos.length > 0 ? Math.round((completedCount / videos.length) * 100) : 0;

  const filteredVideos = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    if (!query) {
      return videos;
    }
    return videos.filter(
      (video) =>
        video.title.toLowerCase().includes(query) ||
        video.fileName.toLowerCase().includes(query),
    );
  }, [deferredSearch, videos]);

  useEffect(() => {
    const container = listRef.current;
    const node = activeRowRef.current;
    if (!container || !node) {
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const nodeRect = node.getBoundingClientRect();
    if (nodeRect.top < containerRect.top + 8) {
      container.scrollTop -= containerRect.top - nodeRect.top + 8;
    } else if (nodeRect.bottom > containerRect.bottom - 8) {
      container.scrollTop += nodeRect.bottom - containerRect.bottom + 8;
    }
  }, [currentVideoId, customPlaylist?.id, filteredVideos.length, playlist.id]);

  return (
    <section
      aria-label="Playlist queue"
      className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
    >
      <div className="border-b border-border-subtle px-4 py-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              <ListVideo className="h-3.5 w-3.5" aria-hidden="true" />
              Playlist Queue
            </p>
            <h2
              className="mt-1 text-sm font-semibold leading-snug text-text-primary line-clamp-2"
              title={queueTitle}
            >
              {queueTitle}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {isDrive && (
              <>
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-accent-primary/30 bg-accent-primary/10 px-2 py-0.5 text-[10px] font-medium text-accent-primary"
                  title="Google Drive playlist"
                >
                  <Cloud className="h-3 w-3" aria-hidden="true" />
                  Cloud
                </span>
                <button
                  type="button"
                  onClick={() => syncDrivePlaylist.mutate(playlist.id)}
                  disabled={syncDrivePlaylist.isPending}
                  title="Sync Folder"
                  aria-label="Sync Google Drive folder"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-subtle bg-bg-elevated text-text-secondary transition-colors hover:bg-bg-hover hover:text-accent-hover disabled:opacity-60"
                >
                  {syncDrivePlaylist.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </>
            )}
            <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium text-text-secondary">
              {customPlaylist ? 'Virtual' : playlist.examTag}
            </span>
          </div>
        </div>
        {isDrive && syncDrivePlaylist.isError && (
          <p className="mt-1.5 text-[11px] text-status-warning">
            {syncDrivePlaylist.error instanceof Error
              ? syncDrivePlaylist.error.message
              : 'Unable to sync Drive folder.'}
          </p>
        )}

        <p className="mt-1.5 truncate text-[11px] text-text-muted">
          {queueMeta}
        </p>

        <div className="mt-3">
          <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary">
            <span className="font-mono tabular-nums">
              {completedCount} / {videos.length} lectures • {progressPercent}%
            </span>
            <span className="font-mono tabular-nums text-accent-primary">
              {formatSpeed(activeSpeed)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg-elevated">
            <div
              className={`h-full transition-[width] ${
                progressPercent >= 100 ? 'bg-status-complete' : 'bg-status-danger'
              }`}
              style={{ width: `${Math.min(100, progressPercent)}%` }}
            />
          </div>
          <div className="mt-2.5">
            <RemainingTimeBadge remainingSec={remainingSec} preferredSpeed={activeSpeed} />
          </div>
        </div>

        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search in playlist..."
            aria-label="Search in playlist"
            className="h-8 w-full rounded-lg border border-border-subtle bg-bg-base pl-8 pr-8 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear playlist search"
              className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div
        ref={listRef}
        className="relative max-h-[calc(100vh-340px)] min-h-[220px] overflow-y-auto p-1.5"
      >
        {filteredVideos.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <Search className="h-6 w-6 text-text-muted" aria-hidden="true" />
            <p className="mt-2 text-xs font-medium text-text-primary">No lectures found</p>
            <p className="mt-1 text-[11px] text-text-muted">
              Try a different title or filename.
            </p>
          </div>
        ) : (
          filteredVideos.map((video) => (
            <div
              key={video.id}
              ref={video.id === currentVideoId ? activeRowRef : undefined}
            >
              <VideoRow
                video={video}
                isActive={video.id === currentVideoId}
                linkSearch={linkSearch}
                onToggleComplete={handleToggleComplete}
                completing={
                  toggleComplete.isPending &&
                  toggleComplete.variables?.videoId === video.id
                }
              />
            </div>
          ))
        )}
      </div>
    </section>
  );
}
