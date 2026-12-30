import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Check, ListPlus, Loader2, Plus, X } from 'lucide-react';
import {
  useAddToCustomPlaylist,
  useCreateCustomPlaylist,
  useCustomPlaylists,
  useRemoveFromCustomPlaylist,
} from '../../api/hooks';

interface AddToCustomPlaylistModalProps {
  open: boolean;
  videoId: string;
  videoTitle: string;
  onClose: () => void;
}

export function AddToCustomPlaylistModal({
  open,
  videoId,
  videoTitle,
  onClose,
}: AddToCustomPlaylistModalProps) {
  const [newTitle, setNewTitle] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const playlistsQuery = useCustomPlaylists();
  const addItem = useAddToCustomPlaylist();
  const removeItem = useRemoveFromCustomPlaylist();
  const createPlaylist = useCreateCustomPlaylist();

  useEffect(() => {
    if (!open) return;
    setNewTitle('');
    setFeedback(null);
    addItem.reset();
    removeItem.reset();
    createPlaylist.reset();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, videoId]);

  if (!open) {
    return null;
  }

  const playlists = playlistsQuery.data ?? [];
  const busy = addItem.isPending || removeItem.isPending || createPlaylist.isPending;
  const error =
    (addItem.error instanceof Error && addItem.error.message) ||
    (removeItem.error instanceof Error && removeItem.error.message) ||
    (createPlaylist.error instanceof Error && createPlaylist.error.message) ||
    (playlistsQuery.error instanceof Error && playlistsQuery.error.message) ||
    null;

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title || createPlaylist.isPending) return;
    setFeedback(null);
    createPlaylist.mutate(
      { title },
      {
        onSuccess: (created) => {
          setNewTitle('');
          addItem.mutate(
            { playlistId: created.id, videoId },
            {
              onSuccess: () => setFeedback(`Created "${created.title}" and added lecture.`),
            },
          );
        },
      },
    );
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close add to playlist dialog"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add lecture to playlist"
        className="relative flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-primary/15 text-accent-primary">
              <ListPlus className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-text-primary">Add to playlist</h2>
              <p className="mt-0.5 truncate text-xs text-text-secondary" title={videoTitle}>
                {videoTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add to playlist dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {playlistsQuery.isLoading && (
            <div className="space-y-2">
              {[0, 1, 2].map((index) => (
                <div
                  key={index}
                  className="h-14 animate-pulse rounded-lg border border-border-subtle bg-bg-surface"
                />
              ))}
            </div>
          )}

          {!playlistsQuery.isLoading && playlists.length === 0 && (
            <p className="rounded-lg border border-dashed border-border-subtle px-4 py-6 text-center text-xs text-text-secondary">
              No custom playlists yet. Create one below.
            </p>
          )}

          <div className="space-y-2">
            {playlists.map((playlist) => {
              const contains = playlist.items.some((item) => item.videoId === videoId);
              return (
                <div
                  key={playlist.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-bg-surface px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text-primary">
                      {playlist.title}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-text-muted">
                      {playlist.itemCount} {playlist.itemCount === 1 ? 'lecture' : 'lectures'}
                      {playlist.isSystem ? ' · Built-in' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setFeedback(null);
                      if (contains) {
                        removeItem.mutate({ playlistId: playlist.id, videoId });
                      } else {
                        addItem.mutate(
                          { playlistId: playlist.id, videoId },
                          {
                            onSuccess: () => setFeedback(`Added to ${playlist.title}.`),
                          },
                        );
                      }
                    }}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      contains
                        ? 'border-status-complete/40 bg-status-complete/10 text-status-complete hover:bg-status-complete/15'
                        : 'border-border-subtle bg-bg-elevated text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    {contains ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Added
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {feedback && (
            <p className="mt-3 rounded-lg border border-status-complete/40 bg-status-complete/10 px-3 py-2 text-xs text-status-complete">
              {feedback}
            </p>
          )}
          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          )}
        </div>

        <form
          onSubmit={handleCreate}
          className="flex items-center gap-2 border-t border-border-subtle px-5 py-4"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            maxLength={200}
            placeholder="New playlist name..."
            aria-label="New custom playlist name"
            className="h-9 min-w-0 flex-1 rounded-lg border border-border-subtle bg-bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
          />
          <button
            type="submit"
            disabled={!newTitle.trim() || busy}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-accent-primary px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {createPlaylist.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Create
          </button>
        </form>
      </div>
    </div>
  );
}
