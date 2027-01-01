import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Play, Search, StickyNote, Trash2, X } from 'lucide-react';
import { useDeleteNote, useInfiniteNotes, usePlaylists, useUpdateNote } from '../api/hooks';
import type { NoteWithContext } from '../api/types';
import { Button } from '../components/ui/Button';
import { DropdownMenu } from '../components/ui/DropdownMenu';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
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
    <div className="mx-auto max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-[-0.015em] text-text-primary">
          Revision Hub
        </h1>
        <span className="font-mono text-xs tabular-nums text-text-muted">
          {notes.length} {notes.length === 1 ? 'note' : 'notes'}
        </span>
      </header>

      <section className="mt-4 space-y-2.5 border-y border-[var(--border-subtle)] py-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <Input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notes"
              aria-label="Search revision notes"
              className="h-9 pl-9 text-sm"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear notes search"
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={examTag}
              onChange={(event) => setExamTag(event.target.value)}
              aria-label="Filter notes by exam"
              className="h-9 w-auto text-xs"
            >
              <option value="">All exams</option>
              {examOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>

            <Select
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              aria-label="Filter notes by subject"
              className="h-9 w-auto text-xs"
            >
              <option value="">All subjects</option>
              {subjectOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTag('')}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              tag === ''
                ? 'border-accent-primary/50 bg-accent-primary/15 text-accent-primary'
                : 'border-[var(--border-subtle)] text-text-secondary hover:bg-bg-hover'
            }`}
          >
            All tags
          </button>
          {NOTE_TAG_OPTIONS.map((option) => {
            const active = tag === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setTag(active ? '' : option.value)}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
                style={{
                  borderColor: active ? option.color : 'var(--border-subtle)',
                  backgroundColor: active ? `${option.color}1f` : 'transparent',
                  color: active ? option.color : 'var(--text-secondary)',
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: option.color }}
                  aria-hidden="true"
                />
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      {notesQuery.isError && (
        <div className="mt-4 border-b border-status-danger/30 pb-3 text-sm text-status-danger">
          {notesQuery.error instanceof Error
            ? notesQuery.error.message
            : 'Unable to load notes.'}
        </div>
      )}

      {notesQuery.isLoading && (
        <div className="mt-2">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="space-y-2 border-b border-[var(--border-subtle)] py-4"
            >
              <div className="h-4 w-1/2 animate-pulse rounded bg-bg-elevated" />
              <div className="h-3 w-4/5 animate-pulse rounded bg-bg-elevated" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-bg-elevated" />
            </div>
          ))}
        </div>
      )}

      {!notesQuery.isLoading && !notesQuery.isError && notes.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <StickyNote className="h-6 w-6 text-text-muted" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-text-primary">
            {hasFilters ? 'No notes match these filters' : 'No revision notes yet'}
          </h2>
          <p className="mt-1 max-w-md text-sm text-text-secondary">
            {hasFilters
              ? 'Clear a filter or search for a different keyword.'
              : 'While watching any lecture, press N to bookmark a formula, trick, doubt, or PYQ at that timestamp.'}
          </p>
          {hasFilters ? (
            <Button size="sm" variant="secondary" className="mt-4" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : (
            <Link
              to="/courses"
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-accent-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              Browse courses
            </Link>
          )}
        </div>
      )}

      {notes.length > 0 && (
        <ul className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
          {notes.map((note) => {
            const style = noteTagMeta(note.tag);
            const isEditing = editingId === note.id;
            const watchHref = `/watch/${note.videoId}?t=${Math.floor(note.timestampSec)}`;
            return (
              <li key={note.id} className="group flex items-start gap-3 py-3.5 sm:gap-4">
                {isEditing ? (
                  <form
                    onSubmit={(event) => handleSaveEdit(event, note)}
                    className="flex min-w-0 flex-1 flex-col gap-2.5"
                  >
                    <Input
                      type="text"
                      value={editTitle}
                      onChange={(event) => setEditTitle(event.target.value)}
                      maxLength={200}
                      aria-label="Edit note title"
                      className="h-9 text-sm"
                    />
                    <textarea
                      value={editContent}
                      onChange={(event) => setEditContent(event.target.value)}
                      rows={4}
                      maxLength={20_000}
                      aria-label="Edit note content"
                      className="w-full resize-y rounded-lg border border-[var(--border-subtle)] bg-bg-surface px-3 py-2 text-sm leading-relaxed text-text-primary focus:border-[var(--border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {NOTE_TAG_OPTIONS.map((option) => {
                        const active = editTag === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => setEditTag(option.value)}
                            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
                            style={{
                              borderColor: active ? option.color : 'var(--border-subtle)',
                              backgroundColor: active ? `${option.color}1f` : 'transparent',
                              color: active ? option.color : 'var(--text-secondary)',
                            }}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: option.color }}
                              aria-hidden="true"
                            />
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        type="submit"
                        disabled={!editTitle.trim()}
                        loading={updateNote.isPending}
                      >
                        Save
                      </Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <Link
                      to={watchHref}
                      className="mt-0.5 inline-flex shrink-0 items-center gap-1 font-mono text-xs tabular-nums text-accent-primary transition-colors hover:text-accent-hover hover:underline"
                      title="Jump to timestamp"
                    >
                      <Play className="h-3 w-3" fill="currentColor" aria-hidden="true" />
                      {formatTime(note.timestampSec)}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-medium leading-snug text-text-primary">
                        {note.title}
                      </h2>
                      {note.content && (
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-text-secondary line-clamp-2">
                          {note.content}
                        </p>
                      )}
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-text-muted">
                        <span
                          className="inline-flex items-center gap-1.5"
                          style={{ color: style.color }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: style.color }}
                            aria-hidden="true"
                          />
                          {style.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{note.examTag}</span>
                        <span aria-hidden="true">·</span>
                        <span>{note.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate" title={note.videoTitle}>
                          {note.playlistTitle} · {note.videoTitle}
                        </span>
                      </p>
                    </div>

                    <DropdownMenu
                      ariaLabel={`Actions for note ${note.title}`}
                      items={[
                        {
                          label: 'Edit',
                          icon: Pencil,
                          onSelect: () => startEdit(note),
                        },
                        {
                          label: 'Delete',
                          icon: Trash2,
                          danger: true,
                          disabled: deleteNote.isPending,
                          onSelect: () => deleteNote.mutate(note.id),
                        },
                      ]}
                    />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {notesQuery.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void notesQuery.fetchNextPage()}
            loading={notesQuery.isFetchingNextPage}
          >
            Load more notes
          </Button>
        </div>
      )}
    </div>
  );
}
