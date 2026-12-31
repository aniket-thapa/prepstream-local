import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  FileText,
  Film,
  ListVideo,
  Loader2,
  Search,
  StickyNote,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useSearch } from '../../api/hooks';
import { useUiStore } from '../../store/uiStore';
import { formatTime } from '../../utils/format';

interface PaletteItem {
  key: string;
  group: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  to?: string;
  href?: string;
}

export function CommandPalette() {
  const open = useUiStore((state) => state.commandPaletteOpen);
  const setOpen = useUiStore((state) => state.setCommandPaletteOpen);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query.trim());
  const searchQuery = useSearch(deferredQuery);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(!useUiStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setOpen]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const data = searchQuery.data;
    if (!deferredQuery || !data) {
      return [];
    }
    const list: PaletteItem[] = [];
    for (const video of data.videos) {
      list.push({
        key: `video-${video.id}`,
        group: 'Lectures',
        icon: Film,
        title: video.title,
        subtitle: `${video.examTag} · ${video.subject} · ${video.teacher} · ${formatTime(video.durationSec)}`,
        to: `/watch/${video.id}`,
      });
    }
    for (const playlist of data.playlists) {
      list.push({
        key: `playlist-${playlist.id}`,
        group: 'Playlists',
        icon: ListVideo,
        title: playlist.title,
        subtitle: `${playlist.examTag} · ${playlist.subject} · ${playlist.teacher} · ${playlist.videoCount} lectures`,
        to: playlist.firstVideoId ? `/watch/${playlist.firstVideoId}` : '/courses',
      });
    }
    for (const note of data.notes) {
      list.push({
        key: `note-${note.id}`,
        group: 'Bookmarks & Notes',
        icon: StickyNote,
        title: note.title,
        subtitle: `${note.videoTitle} · ${formatTime(note.timestampSec)} · ${note.tag}`,
        to: `/watch/${note.videoId}?t=${Math.floor(note.timestampSec)}`,
      });
    }
    for (const doc of data.documents) {
      list.push({
        key: `doc-${doc.id}`,
        group: 'PDF Materials',
        icon: FileText,
        title: doc.title,
        subtitle: `${doc.playlistTitle} · ${doc.fileType.toUpperCase()}`,
        href: `/api/stream/doc/${encodeURIComponent(doc.id)}`,
      });
    }
    return list;
  }, [deferredQuery, searchQuery.data]);

  useEffect(() => {
    setActiveIndex(0);
  }, [items.length, deferredQuery]);

  if (!open) {
    return null;
  }

  const close = () => setOpen(false);

  const handleSelect = (item: PaletteItem | undefined) => {
    if (!item) return;
    close();
    if (item.href) {
      window.open(item.href, '_blank', 'noopener,noreferrer');
      return;
    }
    if (item.to) {
      navigate(item.to);
    }
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (items.length === 0 ? 0 : (index + 1) % items.length));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) =>
        items.length === 0 ? 0 : (index - 1 + items.length) % items.length,
      );
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      handleSelect(items[activeIndex]);
    }
  };

  let lastGroup = '';

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[12vh]">
      <button
        type="button"
        aria-label="Close command palette"
        onClick={close}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global search"
        className="relative flex max-h-[72vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-border-subtle px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search lectures, playlists, teachers, PDFs, notes..."
            aria-label="Search everything"
            maxLength={120}
            className="min-w-0 flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          {searchQuery.isFetching && (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent-primary" aria-hidden="true" />
          )}
          <kbd className="hidden shrink-0 rounded border border-border-subtle bg-bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-muted sm:inline">
            Esc
          </kbd>
          <button
            type="button"
            onClick={close}
            aria-label="Close search"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-bg-hover hover:text-text-primary sm:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {!deferredQuery && (
            <div className="px-3 py-8 text-center">
              <BookOpen className="mx-auto h-6 w-6 text-text-muted" aria-hidden="true" />
              <p className="mt-2 text-sm text-text-secondary">
                Search across your entire offline library
              </p>
              <p className="mt-1 text-xs text-text-muted">
                Use ↑ ↓ to move and Enter to open. Ctrl+K toggles this palette anytime.
              </p>
            </div>
          )}

          {deferredQuery && searchQuery.isLoading && (
            <div className="space-y-2 p-2">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="h-12 animate-pulse rounded-lg bg-bg-surface" />
              ))}
            </div>
          )}

          {deferredQuery && searchQuery.isError && (
            <p className="px-3 py-8 text-center text-sm text-status-danger">
              {searchQuery.error instanceof Error
                ? searchQuery.error.message
                : 'Search failed.'}
            </p>
          )}

          {deferredQuery && !searchQuery.isLoading && !searchQuery.isError && items.length === 0 && (
            <div className="px-3 py-10 text-center">
              <p className="text-sm font-medium text-text-primary">
                No matches for “{deferredQuery}”
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                Try a lecture name, subject, teacher, tag, or note keyword.
              </p>
            </div>
          )}

          {items.map((item, index) => {
            const showHeader = item.group !== lastGroup;
            lastGroup = item.group;
            const active = index === activeIndex;
            const Icon = item.icon;
            return (
              <div key={item.key}>
                {showHeader && (
                  <p className="px-2.5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-text-muted first:pt-1">
                    {item.group}
                  </p>
                )}
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => handleSelect(item)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    active ? 'bg-bg-hover' : 'hover:bg-bg-hover/60'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-accent-primary/20 text-accent-primary'
                        : 'bg-bg-surface text-text-secondary'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text-primary">
                      {item.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-text-secondary">
                      {item.subtitle}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 font-mono text-[10px] ${active ? 'text-accent-primary' : 'text-text-muted'}`}
                  >
                    ↵
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
