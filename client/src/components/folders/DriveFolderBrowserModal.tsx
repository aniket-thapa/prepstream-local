import { useDeferredValue, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Folder,
  FolderOpen,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import {
  useAddDriveFolder,
  useDriveFolderBrowse,
  useFolders,
} from '../../api/hooks';
import type { DriveFolderBrowseItem, FolderMode } from '../../api/types';

interface DriveFolderBrowserModalProps {
  open: boolean;
  accountId: string | null;
  accountEmail?: string;
  onClose: () => void;
}

interface Breadcrumb {
  id: string;
  name: string;
}

type Step = 'browse' | 'details';

const EXAM_PRESETS = ['UPSC', 'SSC', 'GATE', 'Banking / IBPS', 'Railways / RRB', 'State PCS', 'Defence'];

function cleanFolderName(name: string): string {
  return name.replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || name;
}

export function DriveFolderBrowserModal({
  open,
  accountId,
  accountEmail,
  onClose,
}: DriveFolderBrowserModalProps) {
  const [mode, setMode] = useState<'mydrive' | 'shared'>('mydrive');
  const [crumbs, setCrumbs] = useState<Breadcrumb[]>([{ id: 'root', name: 'My Drive' }]);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [step, setStep] = useState<Step>('browse');
  const [selectedFolder, setSelectedFolder] = useState<Breadcrumb | null>(null);
  const [folderName, setFolderName] = useState('');
  const [exam, setExam] = useState('');
  const [subject, setSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [folderMode, setFolderMode] = useState<FolderMode>('SINGLE_COURSE');

  const foldersQuery = useFolders();
  const currentFolder = crumbs[crumbs.length - 1] ?? {
    id: 'root',
    name: mode === 'mydrive' ? 'My Drive' : 'Shared with Me',
  };
  const rootName = mode === 'mydrive' ? 'My Drive' : 'Shared with Me';
  const browseParentId = currentFolder.id === 'root' ? undefined : currentFolder.id;

  const browseQuery = useDriveFolderBrowse(
    accountId,
    {
      mode,
      parentId: browseParentId,
      search: deferredSearch,
    },
    open && Boolean(accountId),
  );
  const addDriveFolder = useAddDriveFolder();

  useEffect(() => {
    if (!open) {
      return;
    }
    setMode('mydrive');
    setCrumbs([{ id: 'root', name: 'My Drive' }]);
    setSearch('');
    setStep('browse');
    setSelectedFolder(null);
    setFolderName('');
    setExam('');
    setSubject('');
    setTeacher('');
    setFolderMode('SINGLE_COURSE');
    addDriveFolder.reset();
    // Reset the wizard only when the modal transitions to open or the account changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, accountId]);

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

  const files: DriveFolderBrowseItem[] =
    browseQuery.data?.pages.flatMap((page) => page.files) ?? [];
  const browseError =
    browseQuery.error instanceof Error ? browseQuery.error.message : null;
  const addError =
    addDriveFolder.error instanceof Error ? addDriveFolder.error.message : null;
  const atRoot = currentFolder.id === 'root';
  const searchActive = deferredSearch.trim().length > 0;
  const currentAlreadyAdded =
    !atRoot &&
    (foldersQuery.data ?? []).some(
      (folder) =>
        folder.driveFolderId === currentFolder.id && folder.driveAccountId === accountId,
    );

  const handleModeChange = (nextMode: 'mydrive' | 'shared') => {
    setMode(nextMode);
    setCrumbs([
      { id: 'root', name: nextMode === 'mydrive' ? 'My Drive' : 'Shared with Me' },
    ]);
    setSearch('');
    setStep('browse');
  };

  const handleOpenFolder = (item: DriveFolderBrowseItem) => {
    if (search.trim().length > 0) {
      setSearch('');
      setCrumbs([{ id: 'root', name: rootName }, { id: item.id, name: item.name }]);
    } else {
      setCrumbs((previous) => [...previous, { id: item.id, name: item.name }]);
    }
    setStep('browse');
  };

  const handleGoUp = () => {
    if (crumbs.length > 1) {
      setCrumbs((previous) => previous.slice(0, -1));
    }
    setSearch('');
  };

  const handleCrumbClick = (index: number) => {
    setCrumbs((previous) => previous.slice(0, index + 1));
    setSearch('');
    setStep('browse');
  };

  const handleSelectCurrent = () => {
    if (atRoot || currentAlreadyAdded) {
      return;
    }
    const selected = { id: currentFolder.id, name: currentFolder.name };
    setSelectedFolder(selected);
    setFolderName(cleanFolderName(currentFolder.name));
    setStep('details');
  };

  const handleAddSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accountId || !selectedFolder) {
      return;
    }
    addDriveFolder.mutate(
      {
        accountId,
        driveFolderId: selectedFolder.id,
        name: folderName.trim() || cleanFolderName(selectedFolder.name),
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
        aria-label="Close Google Drive folder browser"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add Google Drive folder"
        className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-semibold text-text-primary">
              <Cloud className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              {step === 'browse' ? 'Choose a Google Drive folder' : 'Drive folder details'}
            </h2>
            <p className="pt-1 text-xs text-text-secondary">
              {step === 'browse'
                ? 'Only the folder you select is indexed. Nothing else in your Drive is scanned.'
                : 'Optional tags help organize indexed playlist folders.'}
            </p>
            {accountEmail && (
              <p className="mt-1 truncate font-mono text-[11px] text-text-muted" title={accountEmail}>
                {accountEmail}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Drive folder browser"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {step === 'browse' ? (
          <>
            <div className="space-y-3 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-border-subtle bg-bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => handleModeChange('mydrive')}
                    aria-pressed={mode === 'mydrive'}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      mode === 'mydrive'
                        ? 'bg-bg-hover text-text-primary'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    My Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange('shared')}
                    aria-pressed={mode === 'shared'}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      mode === 'shared'
                        ? 'bg-bg-hover text-text-primary'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    Shared with Me
                  </button>
                </div>
                {!accountId && (
                  <span className="text-xs text-status-warning">Connect a Drive account first.</span>
                )}
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search folders in Google Drive..."
                  aria-label="Search Google Drive folders"
                  className="h-9 w-full rounded-lg border border-border-subtle bg-bg-surface pl-9 pr-8 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear Drive folder search"
                    className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-2 py-1.5">
                <button
                  type="button"
                  onClick={handleGoUp}
                  disabled={crumbs.length <= 1 && !searchActive}
                  title="Up one level"
                  aria-label="Up one level"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <nav
                  aria-label="Google Drive breadcrumbs"
                  className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
                >
                  {(searchActive ? [{ id: 'root', name: rootName }] : crumbs).map((crumb, index, list) => {
                    const isLast = index === list.length - 1;
                    return (
                      <span key={`${crumb.id}-${index}`} className="flex shrink-0 items-center gap-1">
                        {index > 0 && (
                          <ChevronRight className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                        )}
                        <button
                          type="button"
                          onClick={() => handleCrumbClick(index)}
                          disabled={isLast && !searchActive}
                          className={`truncate rounded px-1.5 py-0.5 text-xs transition-colors ${
                            isLast && !searchActive
                              ? 'font-medium text-text-primary'
                              : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                          }`}
                        >
                          {crumb.name}
                        </button>
                      </span>
                    );
                  })}
                  {searchActive && (
                    <span className="ml-1 shrink-0 rounded-full border border-border-subtle px-2 py-0.5 text-[10px] font-medium text-text-muted">
                      Search results
                    </span>
                  )}
                </nav>
              </div>

              {browseError && (
                <div className="flex items-start gap-2 rounded-lg border border-status-warning/40 bg-status-warning/10 px-3 py-2 text-xs text-status-warning">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="break-words">{browseError}</span>
                </div>
              )}
            </div>

            <div className="min-h-[260px] flex-1 overflow-y-auto border-y border-border-subtle bg-bg-surface">
              {browseQuery.isLoading ? (
                <div className="space-y-1 p-2">
                  {[0, 1, 2, 3, 4].map((row) => (
                    <div key={row} className="flex items-center gap-3 px-3 py-2.5">
                      <div className="h-4 w-4 animate-pulse rounded bg-bg-elevated" />
                      <div className="h-4 w-1/2 animate-pulse rounded bg-bg-elevated" />
                    </div>
                  ))}
                </div>
              ) : files.length > 0 ? (
                <>
                  <ul>
                    {files.map((item) => (
                      <li key={item.id} className="border-b border-border-subtle last:border-b-0">
                        <button
                          type="button"
                          onClick={() => handleOpenFolder(item)}
                          className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-bg-hover focus:outline-none focus-visible:bg-bg-hover"
                        >
                          <Folder
                            className="h-4 w-4 shrink-0 text-accent-primary"
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1 truncate text-sm text-text-primary">
                            {item.name}
                          </span>
                          {item.alreadyAdded && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-status-complete/30 bg-status-complete/10 px-2 py-0.5 text-[10px] font-medium text-status-complete">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Already Added
                            </span>
                          )}
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {browseQuery.hasNextPage && (
                    <div className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => void browseQuery.fetchNextPage()}
                        disabled={browseQuery.isFetchingNextPage}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-bg-hover disabled:opacity-60"
                      >
                        {browseQuery.isFetchingNextPage && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        )}
                        Load More Folders
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 px-6 text-center">
                  <FolderOpen className="h-7 w-7 text-text-muted" aria-hidden="true" />
                  <p className="text-sm text-text-secondary">
                    {searchActive
                      ? `No folders match "${deferredSearch.trim()}".`
                      : mode === 'shared'
                        ? 'No shared folders here.'
                        : 'No subfolders here.'}
                  </p>
                  {!atRoot && !searchActive && (
                    <p className="text-xs text-text-muted">
                      You can select this folder to sync its lectures.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-text-muted">
                {currentAlreadyAdded
                  ? 'This folder is already registered.'
                  : atRoot
                    ? 'Open a folder to select it. The Drive root cannot be added.'
                    : currentFolder.id}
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
                  disabled={atRoot || currentAlreadyAdded || !accountId}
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
                  Selected Google Drive folder
                </p>
                <p className="mt-1 break-all font-mono text-xs text-text-primary">
                  {selectedFolder?.name}
                </p>
                <p className="mt-0.5 break-all font-mono text-[10px] text-text-muted">
                  {selectedFolder?.id}
                </p>
              </div>

              <div>
                <label htmlFor="drive-folder-name" className="block text-xs font-medium text-text-secondary">
                  Folder name
                </label>
                <input
                  id="drive-folder-name"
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
                <label htmlFor="drive-folder-exam" className="block text-xs font-medium text-text-secondary">
                  Default exam <span className="text-text-muted">(optional)</span>
                </label>
                <input
                  id="drive-folder-exam"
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
                <label htmlFor="drive-folder-subject" className="block text-xs font-medium text-text-secondary">
                  Default subject <span className="text-text-muted">(optional)</span>
                </label>
                <input
                  id="drive-folder-subject"
                  type="text"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  maxLength={80}
                  placeholder="e.g. Polity, Quant, Reasoning"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>

              <div>
                <label htmlFor="drive-folder-teacher" className="block text-xs font-medium text-text-secondary">
                  Default teacher <span className="text-text-muted">(optional)</span>
                </label>
                <input
                  id="drive-folder-teacher"
                  type="text"
                  value={teacher}
                  onChange={(event) => setTeacher(event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Gagan Sir"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
              </div>

              <p className="text-xs leading-relaxed text-text-muted">
                PrepStream only reads this Drive folder and its subfolders. Original files are never
                renamed, moved, or deleted. Existing progress and notes stay on this machine.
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
                disabled={addDriveFolder.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-60"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={addDriveFolder.isPending}
                  className="rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addDriveFolder.isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {addDriveFolder.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  Add Drive Folder
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
