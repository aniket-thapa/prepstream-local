import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  Folder,
  FolderOpen,
  Loader2,
  X,
} from 'lucide-react';
import { useAddFolder, useBrowse } from '../../api/hooks';
import type { FolderMode } from '../../api/types';

interface ServerFolderBrowserModalProps {
  open: boolean;
  onClose: () => void;
}

const EXAM_PRESETS = ['UPSC', 'SSC', 'GATE', 'Banking / IBPS', 'Railways / RRB', 'State PCS', 'Defence'];

function basenameToTitle(fullPath: string): string {
  const trimmed = fullPath.replace(/[\\/]+$/, '');
  const lastSegment = trimmed.split(/[\\/]/).pop() ?? trimmed;
  return lastSegment.replace(/_/g, ' ');
}

export function ServerFolderBrowserModal({ open, onClose }: ServerFolderBrowserModalProps) {
  const [browsePath, setBrowsePath] = useState<string | null>(null);
  const [pathInput, setPathInput] = useState('');
  const [step, setStep] = useState<'browse' | 'details'>('browse');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [folderName, setFolderName] = useState('');
  const [exam, setExam] = useState('');
  const [subject, setSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [folderMode, setFolderMode] = useState<FolderMode>('SINGLE_COURSE');

  const browseQuery = useBrowse(browsePath, open);
  const addFolder = useAddFolder();

  useEffect(() => {
    if (!open) {
      return;
    }
    setBrowsePath(null);
    setPathInput('');
    setStep('browse');
    setSelectedPath(null);
    setFolderName('');
    setExam('');
    setSubject('');
    setTeacher('');
    setFolderMode('SINGLE_COURSE');
    addFolder.reset();
    // Reset the wizard only when the modal transitions to open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const data = browseQuery.data;
  const currentPath = data?.path ?? null;
  const browseError = browseQuery.error instanceof Error ? browseQuery.error.message : null;
  const addError = addFolder.error instanceof Error ? addFolder.error.message : null;

  const goToPath = (nextPath: string | null) => {
    setBrowsePath(nextPath);
    setPathInput(nextPath ?? '');
  };

  const handleNavigate = (nextPath: string) => {
    goToPath(nextPath);
  };

  const handleGoUp = () => {
    if (data?.parentPath) {
      goToPath(data.parentPath);
    } else {
      goToPath(null);
    }
  };

  const handlePathSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = pathInput.trim();
    const nextPath = trimmed.length > 0 ? trimmed : null;
    if (nextPath === browsePath) {
      void browseQuery.refetch();
      return;
    }
    setBrowsePath(nextPath);
  };

  const handleSelectCurrent = () => {
    if (!currentPath) {
      return;
    }
    setSelectedPath(currentPath);
    setFolderName(basenameToTitle(currentPath));
    setStep('details');
  };

  const handleAddSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPath) {
      return;
    }

    addFolder.mutate(
      {
        absPath: selectedPath,
        name: folderName.trim() || undefined,
        defaultExam: exam.trim() || undefined,
        defaultSubject: subject.trim() || undefined,
        defaultTeacher: teacher.trim() || undefined,
        folderMode,
      },
      {
        onSuccess: () => {
          onClose();
        },
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close folder browser"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add lecture folder"
        className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-text-primary">
              {step === 'browse' ? 'Choose a lecture folder' : 'Folder details'}
            </h2>
            <p className="pt-1 text-xs text-text-secondary">
              {step === 'browse'
                ? 'Browse local folders or paste an absolute path.'
                : 'Optional tags help organize playlists once folders are indexed.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close folder browser"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {step === 'browse' ? (
          <>
            <div className="space-y-3 px-5 py-4">
              <form onSubmit={handlePathSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={pathInput}
                  onChange={(event) => setPathInput(event.target.value)}
                  placeholder="/absolute/path/to/lectures"
                  aria-label="Absolute folder path"
                  spellCheck={false}
                  className="min-w-0 flex-1 rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-lg border border-border-subtle bg-bg-hover px-3.5 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-hover/80"
                >
                  Go
                </button>
              </form>

              <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-2 py-1.5">
                <button
                  type="button"
                  onClick={handleGoUp}
                  disabled={!browsePath}
                  title="Up one level"
                  aria-label="Up one level"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="min-w-0 flex-1">
                  {browsePath ? (
                    <p className="truncate font-mono text-xs text-text-secondary" title={browsePath}>
                      {currentPath ?? browsePath}
                    </p>
                  ) : (
                    <p className="text-xs font-medium text-text-secondary">Locations</p>
                  )}
                </div>
              </div>

              {browseError && (
                <div className="flex items-start gap-2 rounded-lg border border-status-warning/40 bg-status-warning/10 px-3 py-2 text-xs text-status-warning">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="break-words">{browseError}</span>
                </div>
              )}
            </div>

            <div className="min-h-[240px] flex-1 overflow-y-auto border-y border-border-subtle bg-bg-surface">
              {browseQuery.isLoading ? (
                <div className="space-y-1 p-2">
                  {[0, 1, 2, 3, 4].map((row) => (
                    <div key={row} className="flex items-center gap-3 px-3 py-2.5">
                      <div className="h-4 w-4 animate-pulse rounded bg-bg-elevated" />
                      <div className="h-4 w-1/2 animate-pulse rounded bg-bg-elevated" />
                    </div>
                  ))}
                </div>
              ) : data && data.entries.length > 0 ? (
                <ul>
                  {data.entries.map((entry) => (
                    <li key={entry.path} className="border-b border-border-subtle last:border-b-0">
                      <button
                        type="button"
                        onClick={() => handleNavigate(entry.path)}
                        className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-bg-hover focus:outline-none focus-visible:bg-bg-hover"
                      >
                        <Folder
                          className="h-4 w-4 shrink-0 text-accent-primary"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-text-primary">
                            {entry.name}
                          </span>
                          {browsePath === null && (
                            <span className="block truncate font-mono text-[11px] text-text-muted">
                              {entry.path}
                            </span>
                          )}
                        </span>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 px-6 text-center">
                  <FolderOpen className="h-7 w-7 text-text-muted" aria-hidden="true" />
                  <p className="text-sm text-text-secondary">
                    {browsePath ? 'No subfolders here.' : 'No browseable locations found.'}
                  </p>
                  {browsePath && (
                    <p className="text-xs text-text-muted">
                      You can still select this folder.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-text-muted">
                {currentPath ?? 'Hidden and system folders are skipped.'}
              </p>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSelectCurrent}
                  disabled={!currentPath}
                  className="rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Select This Folder
                </button>
              </div>
            </div>
          </>
        ) : (
          <form onSubmit={handleAddSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div className="rounded-lg border border-border-subtle bg-bg-surface px-3 py-2.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                  Selected folder
                </p>
                <p className="mt-1 break-all font-mono text-xs text-text-primary">
                  {selectedPath}
                </p>
              </div>

              <div>
                <label htmlFor="folder-name" className="block text-xs font-medium text-text-secondary">
                  Folder name
                </label>
                <input
                  id="folder-name"
                  type="text"
                  value={folderName}
                  onChange={(event) => setFolderName(event.target.value)}
                  required
                  maxLength={120}
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-text-secondary">Course grouping</p>
                <div
                  role="group"
                  aria-label="Course grouping mode"
                  className="mt-1.5 grid grid-cols-2 gap-2"
                >
                  <button
                    type="button"
                    onClick={() => setFolderMode('SINGLE_COURSE')}
                    aria-pressed={folderMode === 'SINGLE_COURSE'}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      folderMode === 'SINGLE_COURSE'
                        ? 'border-accent-primary bg-accent-primary/10'
                        : 'border-border-subtle bg-bg-surface hover:bg-bg-hover'
                    }`}
                  >
                    <span className="block text-xs font-semibold text-text-primary">
                      Single Course
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-text-secondary">
                      Subfolders become topics inside one course
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFolderMode('MULTI_COURSE')}
                    aria-pressed={folderMode === 'MULTI_COURSE'}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      folderMode === 'MULTI_COURSE'
                        ? 'border-accent-primary bg-accent-primary/10'
                        : 'border-border-subtle bg-bg-surface hover:bg-bg-hover'
                    }`}
                  >
                    <span className="block text-xs font-semibold text-text-primary">
                      Multi-Course Library
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-text-secondary">
                      Each direct subfolder becomes its own course
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="folder-exam" className="block text-xs font-medium text-text-secondary">
                  Default exam <span className="text-text-muted">(optional)</span>
                </label>
                <input
                  id="folder-exam"
                  type="text"
                  value={exam}
                  onChange={(event) => setExam(event.target.value)}
                  maxLength={80}
                  placeholder="e.g. SSC CGL, UPSC, GATE CS"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {EXAM_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setExam(preset)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        exam === preset
                          ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                          : 'border-border-subtle text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="folder-subject" className="block text-xs font-medium text-text-secondary">
                  Default subject <span className="text-text-muted">(optional)</span>
                </label>
                <input
                  id="folder-subject"
                  type="text"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  maxLength={80}
                  placeholder="e.g. Polity, Quant, Reasoning"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>

              <div>
                <label htmlFor="folder-teacher" className="block text-xs font-medium text-text-secondary">
                  Default teacher <span className="text-text-muted">(optional)</span>
                </label>
                <input
                  id="folder-teacher"
                  type="text"
                  value={teacher}
                  onChange={(event) => setTeacher(event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Gagan Sir"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>

              <p className="text-xs leading-relaxed text-text-muted">
                PrepStream only reads this folder. Original files are never renamed, moved, or
                deleted.
              </p>

              {addError && (
                <div className="flex items-start gap-2 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="break-words">{addError}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border-subtle px-5 py-4">
              <button
                type="button"
                onClick={() => setStep('browse')}
                disabled={addFolder.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-60"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={addFolder.isPending}
                  className="rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addFolder.isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {addFolder.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  Add Folder
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
