import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { useUpdatePlaylist } from '../../api/hooks';
import type { PlaylistSummary } from '../../api/types';
import { formatSpeed } from '../../utils/format';

interface EditPlaylistModalProps {
  playlist: PlaylistSummary | null;
  onClose: () => void;
}

const EXAM_PRESETS = ['UPSC', 'SSC', 'GATE', 'Banking / IBPS', 'Railways / RRB', 'State PCS', 'Defence'];
const SPEED_PRESETS = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];

export function EditPlaylistModal({ playlist, onClose }: EditPlaylistModalProps) {
  const [title, setTitle] = useState('');
  const [examTag, setExamTag] = useState('');
  const [subject, setSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [preferredSpeed, setPreferredSpeed] = useState(1);
  const [isPinned, setIsPinned] = useState(false);

  const updatePlaylist = useUpdatePlaylist();

  useEffect(() => {
    if (!playlist) {
      return;
    }
    setTitle(playlist.title);
    setExamTag(playlist.examTag);
    setSubject(playlist.subject);
    setTeacher(playlist.teacher);
    setPreferredSpeed(playlist.preferredSpeed);
    setIsPinned(playlist.isPinned);
    updatePlaylist.reset();
    // Reset form only when a different playlist is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlist?.id]);

  useEffect(() => {
    if (!playlist) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [playlist, onClose]);

  if (!playlist) {
    return null;
  }

  const errorMessage =
    updatePlaylist.error instanceof Error ? updatePlaylist.error.message : null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !examTag.trim() || !subject.trim() || !teacher.trim()) {
      return;
    }
    updatePlaylist.mutate(
      {
        id: playlist.id,
        payload: {
          title: title.trim(),
          examTag: examTag.trim(),
          subject: subject.trim(),
          teacher: teacher.trim(),
          preferredSpeed: Number(preferredSpeed.toFixed(2)),
          isPinned,
        },
      },
      {
        onSuccess: () => onClose(),
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close edit playlist dialog"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit playlist metadata"
        className="relative flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-text-primary">Edit playlist</h2>
            <p className="truncate pt-1 font-mono text-[11px] text-text-muted" title={playlist.folderPath}>
              {playlist.folderPath}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit playlist dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div>
              <label htmlFor="playlist-title" className="block text-xs font-medium text-text-secondary">
                Playlist title
              </label>
              <input
                id="playlist-title"
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={200}
                className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
              />
            </div>

            <div>
              <label htmlFor="playlist-exam" className="block text-xs font-medium text-text-secondary">
                Exam tag
              </label>
              <input
                id="playlist-exam"
                type="text"
                value={examTag}
                onChange={(event) => setExamTag(event.target.value)}
                required
                maxLength={80}
                list="exam-tag-presets"
                className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
              />
              <datalist id="exam-tag-presets">
                {EXAM_PRESETS.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXAM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setExamTag(preset)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      examTag === preset
                        ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                        : 'border-border-subtle text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="playlist-subject" className="block text-xs font-medium text-text-secondary">
                  Subject
                </label>
                <input
                  id="playlist-subject"
                  type="text"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  required
                  maxLength={80}
                  placeholder="e.g. Polity, Quant"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>
              <div>
                <label htmlFor="playlist-teacher" className="block text-xs font-medium text-text-secondary">
                  Teacher
                </label>
                <input
                  id="playlist-teacher"
                  type="text"
                  value={teacher}
                  onChange={(event) => setTeacher(event.target.value)}
                  required
                  maxLength={120}
                  placeholder="e.g. Gagan Sir"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="playlist-speed" className="block text-xs font-medium text-text-secondary">
                  Preferred playback speed
                </label>
                <span className="font-mono text-xs font-semibold tabular-nums text-accent-primary">
                  {formatSpeed(preferredSpeed)}
                </span>
              </div>
              <input
                id="playlist-speed"
                type="range"
                min={0.25}
                max={4}
                step={0.05}
                value={preferredSpeed}
                onChange={(event) => setPreferredSpeed(Number(event.target.value))}
                className="mt-2 w-full accent-accent-primary"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SPEED_PRESETS.map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => setPreferredSpeed(speed)}
                    className={`rounded-full border px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors ${
                      Math.abs(preferredSpeed - speed) < 0.001
                        ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                        : 'border-border-subtle text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                    }`}
                  >
                    {formatSpeed(speed)}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border-subtle bg-bg-surface px-3 py-2.5">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(event) => setIsPinned(event.target.checked)}
                className="h-4 w-4 accent-accent-primary"
              />
              <span className="text-sm text-text-primary">Pin to sidebar</span>
            </label>

            {errorMessage && (
              <div className="flex items-start gap-2 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="break-words">{errorMessage}</span>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-border-subtle px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={updatePlaylist.isPending}
              className="rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updatePlaylist.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {updatePlaylist.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
