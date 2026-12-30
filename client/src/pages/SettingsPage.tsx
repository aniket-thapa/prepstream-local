import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Download,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  RefreshCw,
  Target,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import { downloadProfileBackup } from '../api/client';
import {
  useDeleteFolder,
  useFolders,
  useHealth,
  useImportProfile,
  useRescanFolders,
  useSyncCompletionInvalidation,
  useUpdateProfile,
} from '../api/hooks';
import type { ProfileImportSummary, RootFolder } from '../api/types';
import { ServerFolderBrowserModal } from '../components/folders/ServerFolderBrowserModal';
import { LanShareQrModal } from '../components/share/LanShareQrModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

function formatTimestamp(iso: string | null): string {
  if (!iso) {
    return 'Not scanned yet';
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export function SettingsPage() {
  const [browserOpen, setBrowserOpen] = useState(false);
  const [lanShareOpen, setLanShareOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<RootFolder | null>(null);
  const [goalInput, setGoalInput] = useState('180');
  const [goalSaved, setGoalSaved] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<ProfileImportSummary | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const healthQuery = useHealth();
  const foldersQuery = useFolders();
  const deleteFolder = useDeleteFolder();
  const rescan = useRescanFolders();
  const updateProfile = useUpdateProfile();
  const importProfile = useImportProfile();
  const syncQuery = useSyncCompletionInvalidation();
  const isScanning = syncQuery.data?.isScanning ?? false;

  const health = healthQuery.data;
  const activeProfile = health?.activeProfile ?? null;
  const folders = foldersQuery.data ?? [];
  const ffmpegMissing =
    health !== undefined && (!health.ffmpegAvailable || !health.ffprobeAvailable);

  useEffect(() => {
    if (activeProfile) {
      setGoalInput(String(activeProfile.dailyGoalMins));
    }
  }, [activeProfile?.id, activeProfile?.dailyGoalMins]);

  const handleConfirmDelete = () => {
    if (!folderToDelete) {
      return;
    }
    deleteFolder.mutate(folderToDelete.id, {
      onSuccess: () => {
        setFolderToDelete(null);
      },
    });
  };

  const handleCancelDelete = () => {
    deleteFolder.reset();
    setFolderToDelete(null);
  };

  const handleSaveGoal = () => {
    if (!activeProfile) {
      return;
    }
    const parsed = Number(goalInput);
    if (!Number.isFinite(parsed) || parsed < 1) {
      return;
    }
    const dailyGoalMins = Math.min(1440, Math.round(parsed));
    setGoalSaved(false);
    updateProfile.mutate(
      { id: activeProfile.id, payload: { dailyGoalMins } },
      {
        onSuccess: () => {
          setGoalSaved(true);
          window.setTimeout(() => setGoalSaved(false), 2500);
        },
      },
    );
  };

  const handleExport = async () => {
    setExportError(null);
    setExporting(true);
    try {
      await downloadProfileBackup();
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Unable to export backup.');
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    setImportError(null);
    setImportSummary(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      importProfile.mutate(parsed, {
        onSuccess: (data) => {
          setImportSummary(data.summary);
        },
        onError: (error) => {
          setImportError(error instanceof Error ? error.message : 'Unable to import backup.');
        },
      });
    } catch {
      setImportError('Selected file is not valid JSON.');
    }
  };

  const goalError =
    updateProfile.error instanceof Error ? updateProfile.error.message : null;

  return (
    <div className="mx-auto max-w-4xl">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Settings</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Manage local lecture folders and library preferences.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => rescan.mutate(undefined)}
            disabled={isScanning || rescan.isPending || folders.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isScanning || rescan.isPending ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isScanning ? 'Rescanning...' : 'Rescan All'}
          </button>
          <button
            type="button"
            onClick={() => setBrowserOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            Add Lecture Folder
          </button>
        </div>
      </header>

      {ffmpegMissing && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-status-warning/40 bg-status-warning/10 px-4 py-3 text-sm text-status-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">ffmpeg / ffprobe not detected</p>
            <p className="mt-1 text-xs leading-relaxed text-status-warning/90">
              Thumbnail generation and codec fallback need ffmpeg. Install it with{' '}
              <code className="rounded bg-bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-text-primary">
                sudo apt install ffmpeg
              </code>{' '}
              (Linux),{' '}
              <code className="rounded bg-bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-text-primary">
                brew install ffmpeg
              </code>{' '}
              (macOS), or download it from ffmpeg.org for Windows.
            </p>
          </div>
        </div>
      )}

      <section className="mt-8">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-text-primary">Lecture Root Folders</h2>
            <p className="mt-1 text-xs text-text-secondary">
              Read-only access. PrepStream never deletes, renames, or modifies your files.
            </p>
          </div>
          {foldersQuery.data && (
            <span className="shrink-0 rounded-full border border-border-subtle bg-bg-surface px-2.5 py-1 font-mono text-[11px] text-text-secondary">
              {folders.length} {folders.length === 1 ? 'folder' : 'folders'}
            </span>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {foldersQuery.isLoading && (
            <>
              {[0, 1, 2].map((row) => (
                <div
                  key={row}
                  className="flex items-center gap-4 rounded-xl border border-border-subtle bg-bg-surface p-4"
                >
                  <div className="h-10 w-10 animate-pulse rounded-lg bg-bg-elevated" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-1/3 animate-pulse rounded bg-bg-elevated" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-bg-elevated" />
                  </div>
                </div>
              ))}
            </>
          )}

          {foldersQuery.isError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
              <span>
                {foldersQuery.error instanceof Error
                  ? foldersQuery.error.message
                  : 'Unable to load registered folders.'}
              </span>
              <button
                type="button"
                onClick={() => void foldersQuery.refetch()}
                className="rounded-lg border border-status-danger/40 px-3 py-1.5 text-xs font-medium hover:bg-status-danger/15"
              >
                Retry
              </button>
            </div>
          )}

          {!foldersQuery.isLoading && !foldersQuery.isError && folders.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-surface px-6 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-bg-elevated text-accent-primary">
                <FolderOpen className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-text-primary">
                No lecture folders yet
              </h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-text-secondary">
                Add the local folder where your downloaded video lectures are stored. You can
                register as many folders as you need.
              </p>
              <button
                type="button"
                onClick={() => setBrowserOpen(true)}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
                Add Lecture Folder
              </button>
            </div>
          )}

          {!foldersQuery.isLoading &&
            !foldersQuery.isError &&
            folders.map((folder) => (
              <article
                key={folder.id}
                className="rounded-xl border border-border-subtle bg-bg-surface p-4"
              >
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-bg-elevated text-accent-primary">
                    <HardDrive className="h-5 w-5" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-text-primary">
                        {folder.name}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          folder.isOnline
                            ? 'bg-status-complete/10 text-status-complete'
                            : 'bg-status-warning/10 text-status-warning'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            folder.isOnline ? 'bg-status-complete' : 'bg-status-warning'
                          }`}
                          aria-hidden="true"
                        />
                        {folder.isOnline ? 'Online' : 'Drive Offline'}
                      </span>
                    </div>

                    <p
                      className="mt-1 truncate font-mono text-xs text-text-secondary"
                      title={folder.absPath}
                    >
                      {folder.absPath}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-text-secondary">
                      <span className="font-mono tabular-nums">
                        {folder.playlistCount}{' '}
                        {folder.playlistCount === 1 ? 'playlist' : 'playlists'}
                      </span>
                      <span className="text-border-subtle" aria-hidden="true">
                        •
                      </span>
                      <span className="font-mono tabular-nums">
                        {folder.videoCount} {folder.videoCount === 1 ? 'video' : 'videos'}
                      </span>
                      <span className="text-border-subtle" aria-hidden="true">
                        •
                      </span>
                      <span>Scanned: {formatTimestamp(folder.lastScannedAt)}</span>
                      {folder.defaultExam && (
                        <>
                          <span className="text-border-subtle" aria-hidden="true">
                            •
                          </span>
                          <span className="rounded-full border border-border-subtle px-2 py-0.5 text-[11px] text-text-secondary">
                            {folder.defaultExam}
                          </span>
                        </>
                      )}
                      {folder.defaultSubject && (
                        <>
                          <span className="text-border-subtle" aria-hidden="true">
                            •
                          </span>
                          <span className="rounded-full border border-border-subtle px-2 py-0.5 text-[11px] text-text-secondary">
                            {folder.defaultSubject}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      deleteFolder.reset();
                      setFolderToDelete(folder);
                    }}
                    aria-label={`Remove ${folder.name}`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border-subtle px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-status-danger/50 hover:bg-status-danger/10 hover:text-status-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-status-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Remove</span>
                  </button>
                </div>
              </article>
            ))}
        </div>
      </section>

      <section className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-border-subtle bg-bg-surface p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg-elevated text-accent-primary">
              <Target className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-text-primary">Study Profile</h2>
              <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                Active profile:{' '}
                <span className="font-medium text-text-primary">
                  {activeProfile?.name ?? 'Default'}
                </span>
                . Daily goal drives the Home and Analytics progress rings.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label htmlFor="settings-daily-goal" className="sr-only">
                  Daily study goal in minutes
                </label>
                <input
                  id="settings-daily-goal"
                  type="number"
                  min={1}
                  max={1440}
                  value={goalInput}
                  onChange={(event) => setGoalInput(event.target.value)}
                  className="w-28 rounded-lg border border-border-subtle bg-bg-base px-3 py-1.5 font-mono text-sm tabular-nums text-text-primary focus:border-accent-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/30"
                />
                <span className="text-xs text-text-secondary">minutes / day</span>
                <button
                  type="button"
                  onClick={handleSaveGoal}
                  disabled={!activeProfile || updateProfile.isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {updateProfile.isPending && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  Save Goal
                </button>
                {goalSaved && (
                  <span className="text-xs font-medium text-status-complete">Goal saved</span>
                )}
              </div>
              {goalError && (
                <p className="mt-2 text-xs text-status-danger">{goalError}</p>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-bg-surface p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg-elevated text-accent-primary">
              <Wifi className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-text-primary">LAN Sharing</h2>
              <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                Stream to a phone, tablet, or study partner on the same Wi-Fi with a local QR code.
              </p>
              {health?.lanUrl && (
                <p className="mt-2 truncate font-mono text-xs text-text-secondary" title={health.lanUrl}>
                  {health.lanUrl}
                </p>
              )}
              <button
                type="button"
                onClick={() => setLanShareOpen(true)}
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-bg-hover"
              >
                <Wifi className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                Show QR Code
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-4 rounded-xl border border-border-subtle bg-bg-surface p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg-elevated text-accent-primary">
            <Download className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-text-primary">Backup & Portability</h2>
            <p className="mt-1 text-xs leading-relaxed text-text-secondary">
              Export your profile's playlist tags, progress, bookmarked notes, and custom playlists
              as JSON. Import matches lectures by file hash, then by file name.
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExport()}
                disabled={exporting || !activeProfile}
                className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-bg-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                )}
                Export JSON Backup
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                disabled={importProfile.isPending || !activeProfile}
                className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-bg-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {importProfile.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                )}
                Import JSON Backup
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(event) => void handleImportFile(event)}
                aria-label="Import PrepStream backup JSON"
                className="sr-only"
              />
            </div>

            {exportError && (
              <p className="mt-3 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
                {exportError}
              </p>
            )}
            {importError && (
              <p className="mt-3 rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
                {importError}
              </p>
            )}
            {importSummary && (
              <div className="mt-3 rounded-lg border border-status-complete/40 bg-status-complete/10 px-3 py-2 text-xs text-status-complete">
                Import complete: {importSummary.playlistsMatched} playlist tags,{' '}
                {importSummary.progressImported} progress records, {importSummary.notesImported}{' '}
                notes, {importSummary.customPlaylistsImported} custom playlists (
                {importSummary.customPlaylistItemsImported} items).
                {importSummary.unmatchedVideos > 0 && (
                  <span className="mt-1 block text-status-warning">
                    {importSummary.unmatchedVideos} entries skipped because matching lectures are
                    not in your library yet.
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="mt-8 rounded-xl border border-border-subtle bg-bg-surface p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg-elevated text-status-complete">
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-text-primary">100% Local & Offline</h2>
            <p className="mt-1 text-xs leading-relaxed text-text-secondary">
              Folders are indexed on this machine only. No cloud accounts, external APIs, or
              tracking requests are used.
            </p>
          </div>
        </div>
      </section>

      <ServerFolderBrowserModal open={browserOpen} onClose={() => setBrowserOpen(false)} />
      <LanShareQrModal open={lanShareOpen} onClose={() => setLanShareOpen(false)} />

      <ConfirmDialog
        open={folderToDelete !== null}
        title="Remove root folder?"
        description={
          folderToDelete ? (
            <>
              <span className="font-medium text-text-primary">{folderToDelete.name}</span>
              <br />
              <span className="break-all font-mono text-[11px] text-text-muted">
                {folderToDelete.absPath}
              </span>
              <br />
              <span className="mt-2 block">
                This only removes the folder from PrepStream. Files on disk are never deleted.
              </span>
            </>
          ) : null
        }
        confirmLabel={deleteFolder.isPending ? 'Removing...' : 'Remove Folder'}
        pending={deleteFolder.isPending}
        errorMessage={
          deleteFolder.error instanceof Error ? deleteFolder.error.message : null
        }
        onCancel={handleCancelDelete}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
