import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Loader2, StickyNote, X } from 'lucide-react';
import { useCreateNote } from '../../api/hooks';
import { formatTime } from '../../utils/format';
import { NOTE_TAG_OPTIONS, type NoteTagValue } from '../../utils/noteTags';

interface QuickNotePopoverProps {
  open: boolean;
  videoId: string;
  timestampSec: number;
  onClose: () => void;
}

export function QuickNotePopover({
  open,
  videoId,
  timestampSec,
  onClose,
}: QuickNotePopoverProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tag, setTag] = useState<NoteTagValue>('REVISION');
  const titleRef = useRef<HTMLInputElement>(null);
  const createNote = useCreateNote();

  useEffect(() => {
    if (!open) {
      return;
    }
    setTitle('');
    setContent('');
    setTag('REVISION');
    createNote.reset();
    const timer = window.setTimeout(() => {
      titleRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
    // Reset editor only when the popover opens for a new timestamp.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, timestampSec, videoId]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const errorMessage = createNote.error instanceof Error ? createNote.error.message : null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || createNote.isPending) {
      return;
    }
    createNote.mutate(
      {
        videoId,
        timestampSec,
        title: trimmedTitle,
        content: content.trim(),
        tag,
      },
      {
        onSuccess: () => onClose(),
      },
    );
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close quick note editor"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add timestamped note"
        className="relative w-full max-w-lg overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-primary/15 text-accent-primary">
              <StickyNote className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Timestamped note</h2>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-accent-primary">
                at {formatTime(timestampSec)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick note editor"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          <div>
            <label htmlFor="quick-note-title" className="block text-xs font-medium text-text-secondary">
              Title
            </label>
            <input
              ref={titleRef}
              id="quick-note-title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              maxLength={200}
              placeholder="e.g. Percentage shortcut formula"
              className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
            />
          </div>

          <div>
            <label htmlFor="quick-note-content" className="block text-xs font-medium text-text-secondary">
              Notes (Markdown supported)
            </label>
            <textarea
              id="quick-note-content"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={4}
              maxLength={20_000}
              placeholder="Write the key point, formula, trick, or doubt..."
              className="mt-1.5 w-full resize-y rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm leading-relaxed text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-text-secondary">Tag</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {NOTE_TAG_OPTIONS.map((option) => {
                const active = tag === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setTag(option.value)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active ? 'bg-bg-hover text-text-primary' : 'text-text-secondary hover:bg-bg-hover/60'
                    }`}
                    style={{
                      borderColor: active ? option.color : 'var(--border-subtle)',
                      color: active ? option.color : undefined,
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {errorMessage && (
            <div className="flex items-start gap-2 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{errorMessage}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={createNote.isPending}
              className="rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createNote.isPending || !title.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {createNote.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Save Note
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
