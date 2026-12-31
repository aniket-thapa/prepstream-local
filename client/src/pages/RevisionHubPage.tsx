import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Clock3,
  Pencil,
  Play,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { useDeleteNote, useInfiniteNotes, usePlaylists, useUpdateNote } from '../api/hooks';
import type { NoteWithContext } from '../api/types';
import { formatTime } from '../utils/format';
import { NOTE_TAG_OPTIONS, noteTagMeta, type NoteTagValue } from '../utils/noteTags';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.trim().length > 0))].sort((a, b) =>
    collator.compare(a, b),
  );
}

export function RevisionHubPage() {
  const [search, setSearch] = useState('');
  const [examTag, setExamTag] = useState('');
  const [subject, setSubject] = useState('');
  const [tag, setTag] = useState('');
  const notesQuery = useInfiniteNotes({
    search: search.trim() || undefined,
    examTag: examTag || undefined,
    subject: subject || undefined,
    tag: tag || undefined,
    limit: 50,
  });
  const playlistsQuery = usePlaylists();
  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editTag, setEditTag] = useState<NoteTagValue>('REVISION');

  const allPlaylists = playlistsQuery.data ?? [];
  const notes = useMemo(() => notesQuery.data?.pages.flat() ?? [], [notesQuery.data]);
  const examOptions = useMemo(
    () => uniqueSorted(allPlaylists.map((playlist) => playlist.examTag)),
    [allPlaylists],
  );
  const subjectOptions = useMemo(
    () => uniqueSorted(allPlaylists.map((playlist) => playlist.subject)),
    [allPlaylists],
  );

  const hasFilters = Boolean(search.trim() || examTag || subject || tag);

  const clearFilters = () => {
    setSearch('');
    setExamTag('');
    setSubject('');
    setTag('');
  };

  const startEdit = (note: NoteWithContext) => {
    setEditingId(note.id);
    setEditTitle(note.title);
    setEditContent(note.content);
    setEditTag((note.tag as NoteTagValue) || 'REVISION');
  };

  const handleSaveEdit = (event: FormEvent<HTMLFormElement>, note: NoteWithContext) => {
    event.preventDefault();
    const title = editTitle.trim();
    if (!title || updateNote.isPending) return;
    updateNote.mutate(
      {
        id: note.id,
        payload: { title, content: editContent, tag: editTag },
      },
      { onSuccess: () => setEditingId(null) },
    );
  };

  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
            Revision Hub
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Every timestamped formula, trick, PYQ, and doubt bookmark across your courses.
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-text-muted">
          {notes.length} {notes.length === 1 ? 'note' : 'notes'}
        </span>
      </header>

      <section className="mt-4 rounded-xl border border-border-subtle bg-bg-surface p-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notes, titles, video names..."
              aria-label="Search revision notes"
              className="h-9 w-full rounded-lg border border-border-subtle bg-bg-base px-9 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear notes search"
                className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={examTag}
              onChange={(event) => setExamTag(event.target.value)}
              aria-label="Filter notes by exam"
              className="h-9 rounded-lg border border-border-subtle bg-bg-base px-2.5 text-xs text-text-primary focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
            >
              <option value="">All Exams</option>
              {examOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>

            <select
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              aria-label="Filter notes by subject"
              className="h-9 rounded-lg border border-border-subtle bg-bg-base px-2.5 text-xs text-text-primary focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
            >
              <option value="">All Subjects</option>
              {subjectOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setTag('')}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  tag === ''
                    ? 'border-accent-primary/50 bg-accent-primary/15 text-accent-primary'
                    : 'border-border-subtle text-text-secondary hover:bg-bg-hover'
                }`}
              >
                All Tags
              </button>
              {NOTE_TAG_OPTIONS.map((option) => {
                const active = tag === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setTag(active ? '' : option.value)}
                    className="rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
                    style={{
                      borderColor: active ? option.color : 'var(--border-subtle)',
                      backgroundColor: active ? `${option.color}1f` : 'transparent',
                      color: active ? option.color : 'var(--text-secondary)',
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {notesQuery.isError && (
        <div className="mt-4 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
          {notesQuery.error instanceof Error
            ? notesQuery.error.message
            : 'Unable to load notes.'}
        </div>
      )}

      {notesQuery.isLoading && (
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="h-40 animate-pulse rounded-xl bg-bg-surface" />
          ))}
        </div>
      )}

      {!notesQuery.isLoading && !notesQuery.isError && notes.length === 0 && (
        <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-surface px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-bg-elevated text-tag-formula">
            <StickyNote className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-text-primary">
            {hasFilters ? 'No notes match these filters' : 'No revision notes yet'}
          </h2>
          <p className="mt-1 max-w-md text-sm text-text-secondary">
            {hasFilters
              ? 'Clear a filter or search for a different keyword.'
              : 'While watching any lecture, press N or click + Add Note to bookmark a formula, trick, doubt, or PYQ at that exact timestamp.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 rounded-lg border border-border-subtle bg-bg-elevated px-3.5 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-hover"
            >
              Clear Filters
            </button>
          ) : (
            <Link
              to="/courses"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              Browse Courses
            </Link>
          )}
        </div>
      )}

      {notes.length > 0 && (
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {notes.map((note) => {
            const style = noteTagMeta(note.tag);
            const isEditing = editingId === note.id;
            return (
              <article
                key={note.id}
                className="flex flex-col rounded-xl border border-border-subtle bg-bg-surface p-4"
              >
                {isEditing ? (
                  <form onSubmit={(event) => handleSaveEdit(event, note)} className="flex flex-1 flex-col gap-2.5">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(event) => setEditTitle(event.target.value)}
                      maxLength={200}
                      aria-label="Edit note title"
                      className="h-9 w-full rounded-lg border border-border-subtle bg-bg-base px-3 text-sm text-text-primary focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                    />
                    <textarea
                      value={editContent}
                      onChange={(event) => setEditContent(event.target.value)}
                      rows={4}
                      maxLength={20_000}
                      aria-label="Edit note content"
                      className="w-full resize-y rounded-lg border border-border-subtle bg-bg-base px-3 py-2 text-xs leading-relaxed text-text-primary focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {NOTE_TAG_OPTIONS.map((option) => {
                        const active = editTag === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => setEditTag(option.value)}
                            className="rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
                            style={{
                              borderColor: active ? option.color : 'var(--border-subtle)',
                              backgroundColor: active ? `${option.color}1f` : 'transparent',
                              color: active ? option.color : 'var(--text-secondary)',
                            }}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-auto flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!editTitle.trim() || updateNote.isPending}
                        className="rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            color: style.color,
                            borderColor: style.color,
                            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 8%, transparent)',
                          }}
                        >
                          <Bookmark className="h-2.5 w-2.5" aria-hidden="true" />
                          {style.label}
                        </span>
                        <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] text-text-secondary">
                          {note.examTag}
                        </span>
                        <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] text-text-secondary">
                          {note.subject}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => startEdit(note)}
                          aria-label={`Edit note ${note.title}`}
                          title="Edit note"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-bg-hover hover:text-text-primary"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteNote.mutate(note.id)}
                          disabled={deleteNote.isPending}
                          aria-label={`Delete note ${note.title}`}
                          title="Delete note"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-status-danger/10 hover:text-status-danger disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-2.5 text-sm font-semibold text-text-primary">{note.title}</h2>
                    {note.content && (
                      <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-text-secondary line-clamp-5">
                        {note.content}
                      </p>
                    )}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
                      <p className="min-w-0 flex-1 truncate text-[11px] text-text-muted" title={note.videoTitle}>
                        {note.playlistTitle} · {note.videoTitle}
                      </p>
                      <Link
                        to={`/watch/${note.videoId}?t=${Math.floor(note.timestampSec)}`}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-accent-primary/30 bg-accent-primary/10 px-2.5 py-1.5 font-mono text-[11px] font-medium tabular-nums text-accent-primary transition-colors hover:bg-accent-primary/20"
                      >
                        <Clock3 className="h-3 w-3" aria-hidden="true" />
                        {formatTime(note.timestampSec)}
                        <Play className="h-3 w-3" fill="currentColor" aria-hidden="true" />
                      </Link>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

      {notesQuery.hasNextPage && (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={() => void notesQuery.fetchNextPage()}
            disabled={notesQuery.isFetchingNextPage}
            className="rounded-lg border border-border-subtle bg-bg-elevated px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-hover disabled:opacity-60"
          >
            {notesQuery.isFetchingNextPage ? 'Loading...' : 'Load More Notes'}
          </button>
        </div>
      )}
    </div>
  );
}
