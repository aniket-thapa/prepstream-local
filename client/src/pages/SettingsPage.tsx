import { useState } from 'react';
import {
  AlertTriangle,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  useDeleteFolder,
  useFolders,
  useHealth,
  useRescanFolders,
  useSyncCompletionInvalidation,
} from '../api/hooks';
import type { RootFolder } from '../api/types';
import { ServerFolderBrowserModal } from '../components/folders/ServerFolderBrowserModal';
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
  const [folderToDelete, setFolderToDelete] = useState<RootFolder | null>(null);

  const healthQuery = useHealth();
  const foldersQuery = useFolders();
  const deleteFolder = useDeleteFolder();
  const rescan = useRescanFolders();
  const syncQuery = useSyncCompletionInvalidation();
  const isScanning = syncQuery.data?.isScanning ?? false;

  const health = healthQuery.data;
  const folders = foldersQuery.data ?? [];
  const ffmpegMissing =
    health !== undefined && (!health.ffmpegAvailable || !health.ffprobeAvailable);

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
