import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ListPlus,
  Loader2,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  useCreateCustomPlaylist,
  useCustomPlaylists,
  useDeleteCustomPlaylist,
  useRemoveFromCustomPlaylist,
  useReorderCustomPlaylist,
} from '../../api/hooks';
import type { CustomPlaylistDto } from '../../api/types';
import { formatTime } from '../../utils/format';

export function CustomPlaylistManager() {
  const playlistsQuery = useCustomPlaylists();
  const createPlaylist = useCreateCustomPlaylist();
  const deletePlaylist = useDeleteCustomPlaylist();
  const removeItem = useRemoveFromCustomPlaylist();
  const reorder = useReorderCustomPlaylist();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);

  const playlists = playlistsQuery.data ?? [];
  const effectiveSelectedId = useMemo(() => {
    if (selectedId && playlists.some((playlist) => playlist.id === selectedId)) {
      return selectedId;
    }
    return playlists[0]?.id ?? null;
  }, [playlists, selectedId]);

  useEffect(() => {
    if (selectedId && !playlists.some((playlist) => playlist.id === selectedId)) {
      setSelectedId(null);
    }
  }, [playlists, selectedId]);

  const selected = playlists.find((playlist) => playlist.id === effectiveSelectedId) ?? null;
  const firstPlayableItem = selected?.items.find((item) => !item.video.isMissing) ?? null;

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title || createPlaylist.isPending) return;
    createPlaylist.mutate(
      { title },
      {
        onSuccess: (created) => {
          setNewTitle('');
          setCreating(false);
          setSelectedId(created.id);
        },
      },
    );
  };

  const handleMove = (playlist: CustomPlaylistDto, index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= playlist.items.length) return;
    const ids = playlist.items.map((item) => item.videoId);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(target, 0, moved);
    reorder.mutate({ playlistId: playlist.id, videoIds: ids });
  };

  const error =
    (playlistsQuery.error instanceof Error && playlistsQuery.error.message) ||
    (createPlaylist.error instanceof Error && createPlaylist.error.message) ||
    (deletePlaylist.error instanceof Error && deletePlaylist.error.message) ||
    (removeItem.error instanceof Error && removeItem.error.message) ||
    (reorder.error instanceof Error && reorder.error.message) ||
    null;

  if (playlistsQuery.isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="h-64 animate-pulse rounded-xl bg-bg-surface" />
        <div className="h-80 animate-pulse rounded-xl bg-bg-surface" />
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-xs text-status-danger">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="break-words">{error}</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-border-subtle bg-bg-surface p-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Virtual Playlists
            </p>
            <button
              type="button"
              onClick={() => setCreating((value) => !value)}
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2 py-1 text-[11px] font-medium text-text-primary transition-colors hover:bg-bg-hover"
            >
              {creating ? (
                <X className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Plus className="h-3 w-3" aria-hidden="true" />
              )}
              {creating ? 'Cancel' : 'New'}
            </button>
          </div>

          {creating && (
            <form onSubmit={handleCreate} className="mt-2.5 flex gap-1.5">
              <input
                type="text"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                maxLength={200}
                placeholder="Playlist name..."
                aria-label="New custom playlist name"
                autoFocus
                className="h-8 min-w-0 flex-1 rounded-lg border border-border-subtle bg-bg-base px-2.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
              />
              <button
                type="submit"
                disabled={!newTitle.trim() || createPlaylist.isPending}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-accent-primary px-2.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                {createPlaylist.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-3 w-3" aria-hidden="true" />
                )}
                Add
              </button>
            </form>
          )}

          <div className="mt-2.5 space-y-1">
            {playlists.map((playlist) => {
              const active = playlist.id === effectiveSelectedId;
              return (
                <div
                  key={playlist.id}
                  className={`group flex items-center gap-1 rounded-lg border transition-colors ${
                    active
                      ? 'border-accent-primary/40 bg-accent-primary/10'
                      : 'border-transparent hover:bg-bg-hover'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(playlist.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                        active
                          ? 'bg-accent-primary/20 text-accent-primary'
                          : 'bg-bg-elevated text-text-secondary'
                      }`}
                    >
                      <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block truncate text-xs font-medium ${
                          active ? 'text-accent-primary' : 'text-text-primary'
                        }`}
                        title={playlist.title}
                      >
                        {playlist.title}
                      </span>
                      <span className="mt-0.5 block font-mono text-[10px] tabular-nums text-text-muted">
                        {playlist.itemCount} {playlist.itemCount === 1 ? 'lecture' : 'lectures'}
                        {playlist.isSystem ? ' · System' : ''}
                      </span>
                    </span>
                  </button>
                  {!playlist.isSystem && (
                    <button
                      type="button"
                      onClick={() => deletePlaylist.mutate(playlist.id)}
                      disabled={deletePlaylist.isPending}
                      aria-label={`Delete playlist ${playlist.title}`}
                      title="Delete playlist"
                      className="mr-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-text-muted opacity-0 transition-colors hover:bg-status-danger/10 hover:text-status-danger group-hover:opacity-100 focus:opacity-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        <section className="min-w-0 rounded-xl border border-border-subtle bg-bg-surface">
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle px-4 py-3.5">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-text-primary">
                    {selected.title}
                  </h2>
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-text-muted">
                    {selected.completedCount} / {selected.itemCount} completed •{' '}
                    {formatTime(selected.totalDurationSec)} total
                  </p>
                  {selected.description && (
                    <p className="mt-1 text-xs text-text-secondary">{selected.description}</p>
                  )}
                </div>
                {firstPlayableItem && (
                  <Link
                    to={`/watch/${firstPlayableItem.videoId}?customPlaylist=${encodeURIComponent(selected.id)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
                  >
                    <Play className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
                    Play First
                  </Link>
                )}
              </div>

              {selected.items.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-bg-elevated text-text-secondary">
                    <ListPlus className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-3 text-sm font-medium text-text-primary">
                    This playlist is empty
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-text-secondary">
                    Open any lecture and click{' '}
                    <span className="text-text-primary">Add to Playlist</span> to collect weak
                    topics, formulas, or revision lectures across folders.
                  </p>
                </div>
              ) : (
                <ol className="divide-y divide-border-subtle">
                  {selected.items.map((item, index) => (
                    <li key={item.id} className="flex items-center gap-2 p-2.5">
                      <div className="flex shrink-0 flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleMove(selected, index, -1)}
                          disabled={index === 0 || reorder.isPending}
                          aria-label={`Move ${item.video.title} up`}
                          title="Move up"
                          className="flex h-5 w-5 items-center justify-center rounded border border-border-subtle bg-bg-elevated text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(selected, index, 1)}
                          disabled={index === selected.items.length - 1 || reorder.isPending}
                          aria-label={`Move ${item.video.title} down`}
                          title="Move down"
                          className="flex h-5 w-5 items-center justify-center rounded border border-border-subtle bg-bg-elevated text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>

                      <Link
                        to={`/watch/${item.videoId}?customPlaylist=${encodeURIComponent(selected.id)}`}
                        className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1.5 transition-colors hover:bg-bg-hover"
                      >
                        <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-bg-elevated sm:w-28">
                          <img
                            src={`/api/stream/thumb/${item.videoId}`}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1 py-0.5 font-mono text-[10px] font-medium tabular-nums text-text-primary">
                            {formatTime(item.video.durationSec)}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium leading-snug text-text-primary line-clamp-2">
                            {item.video.title}
                          </p>
                          <p className="mt-1 truncate text-[11px] text-text-muted">
                            {item.video.examTag} · {item.video.subject} · {item.video.teacher}
                          </p>
                          <p className="mt-1 font-mono text-[10px] tabular-nums text-text-secondary">
                            {item.video.progress?.isCompleted
                              ? 'Completed'
                              : item.video.progress && item.video.progress.lastPositionSec > 1
                                ? `Resume at ${formatTime(item.video.progress.lastPositionSec)}`
                                : 'Not started'}
                          </p>
                        </div>
                      </Link>

                      <button
                        type="button"
                        onClick={() =>
                          removeItem.mutate({
                            playlistId: selected.id,
                            videoId: item.videoId,
                          })
                        }
                        disabled={removeItem.isPending}
                        aria-label={`Remove ${item.video.title} from ${selected.title}`}
                        title="Remove from playlist"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-status-danger/10 hover:text-status-danger disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <p className="text-sm font-medium text-text-primary">No custom playlist selected</p>
              <p className="mt-1 text-xs text-text-secondary">
                Create a virtual playlist to group lectures from any course.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
