import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  Cloud,
  Download,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  RefreshCw,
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
  useProfiles,
  useRescanFolders,
  useSyncCompletionInvalidation,
  useSyncDriveRoot,
  useUpdateDriveFolder,
  useUpdateFolder,
  useUpdateProfile,
} from '../api/hooks';
import type { ProfileImportSummary, ProfileAppState, RootFolder } from '../api/types';
import { GoogleDriveSettingsSection } from '../components/folders/GoogleDriveSettingsSection';
import { ServerFolderBrowserModal } from '../components/folders/ServerFolderBrowserModal';
import { LanShareQrModal } from '../components/share/LanShareQrModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DropdownMenu } from '../components/ui/DropdownMenu';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Tabs } from '../components/ui/Tabs';
import { formatSpeed } from '../utils/format';

const DRIVE_SYNC_OPTIONS = [
  { value: 0, label: 'Manual' },
  { value: 15, label: '15m' },
  { value: 30, label: '30m' },
  { value: 60, label: '60m' },
];

const PLAYBACK_SPEED_OPTIONS = [
  0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4,
];

type SettingsTab = 'library' | 'drive' | 'playback' | 'backup';

function formatTimestamp(iso: string | null): string {
  if (!iso) {
    return 'Not scanned yet';
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base ${
        checked
          ? 'border-accent-primary bg-accent-primary'
          : 'border-[var(--border-subtle)] bg-bg-surface'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-text-primary transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
        aria-hidden="true"
      />
    </button>
  );
}

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-sm font-medium text-text-primary">{label}</p>
        {description && <p className="mt-0.5 text-xs text-text-secondary">{description}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('library');
  const [browserOpen, setBrowserOpen] = useState(false);
  const [lanShareOpen, setLanShareOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<RootFolder | null>(null);
  const [goalInput, setGoalInput] = useState('180');
  const [goalSaved, setGoalSaved] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<ProfileImportSummary | null>(null);
  const [speedInput, setSpeedInput] = useState(1);
  const [autoplayInput, setAutoplayInput] = useState(true);
  const [silenceEnabledInput, setSilenceEnabledInput] = useState(false);
  const [silenceThresholdInput, setSilenceThresholdInput] = useState(-35);
  const [silenceSpeedInput, setSilenceSpeedInput] = useState(3.5);
  const [silenceMinMsInput, setSilenceMinMsInput] = useState(450);
  const importInputRef = useRef<HTMLInputElement>(null);

  const healthQuery = useHealth();
  const foldersQuery = useFolders();
  const profilesQuery = useProfiles();
  const deleteFolder = useDeleteFolder();
  const rescan = useRescanFolders();
  const syncDriveRoot = useSyncDriveRoot();
  const updateDriveFolder = useUpdateDriveFolder();
  const updateFolder = useUpdateFolder();
  const updateProfile = useUpdateProfile();
  const importProfile = useImportProfile();
  const syncQuery = useSyncCompletionInvalidation();
  const isScanning = Boolean(syncQuery.data?.isScanning || syncQuery.data?.isDriveSyncing);

  const health = healthQuery.data;
  const activeProfile = health?.activeProfile ?? null;
  const folders = foldersQuery.data ?? [];
  const profiles = profilesQuery.data ?? [];
  const profileDetail = profiles.find((profile) => profile.id === activeProfile?.id) ?? null;
  const appState = profileDetail?.appState ?? null;
  const ffmpegMissing =
    health !== undefined && (!health.ffmpegAvailable || !health.ffprobeAvailable);

  useEffect(() => {
    if (activeProfile) {
      setGoalInput(String(activeProfile.dailyGoalMins));
    }
  }, [activeProfile?.id, activeProfile?.dailyGoalMins]);

  useEffect(() => {
    if (!appState) {
      return;
    }
    setSpeedInput(appState.defaultPlaybackSpeed);
    setAutoplayInput(appState.autoplayNext);
    setSilenceEnabledInput(appState.skipSilenceEnabled);
    setSilenceThresholdInput(appState.skipSilenceThresholdDb);
    setSilenceSpeedInput(appState.skipSilenceSpeed);
    setSilenceMinMsInput(appState.skipSilenceMinMs);
  }, [
    profileDetail?.id,
    appState?.defaultPlaybackSpeed,
    appState?.autoplayNext,
    appState?.skipSilenceEnabled,
    appState?.skipSilenceThresholdDb,
    appState?.skipSilenceSpeed,
    appState?.skipSilenceMinMs,
  ]);

  const patchAppState = (patch: Partial<ProfileAppState>) => {
    if (!activeProfile) {
      return;
    }
    updateProfile.mutate({
      id: activeProfile.id,
      payload: { appState: patch },
    });
  };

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
  const folderActionError =
    rescan.error instanceof Error
      ? rescan.error.message
      : syncDriveRoot.error instanceof Error
        ? syncDriveRoot.error.message
        : updateDriveFolder.error instanceof Error
          ? updateDriveFolder.error.message
          : updateFolder.error instanceof Error
            ? updateFolder.error.message
            : null;

  return (
    <div className="mx-auto max-w-3xl">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-[-0.015em] text-text-primary">Settings</h1>
        {activeProfile && (
          <span className="text-xs text-text-secondary">
            Profile · <span className="text-text-primary">{activeProfile.name}</span>
          </span>
        )}
      </header>

      <Tabs
        className="mt-4"
        ariaLabel="Settings sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'library', label: 'Library' },
          { value: 'drive', label: 'Google Drive' },
          { value: 'playback', label: 'Playback' },
          { value: 'backup', label: 'Backup & Share' },
        ]}
      />

      {ffmpegMissing && (
        <div className="mt-5 flex items-start gap-3 border-b border-status-warning/30 pb-4 text-sm text-status-warning">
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

      <div className="mt-6">
        {tab === 'library' && (
          <section aria-label="Library folders">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-text-secondary">
                {folders.length === 0
                  ? 'No folders registered'
                  : `${folders.length} ${folders.length === 1 ? 'folder' : 'folders'} registered · read-only`}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => rescan.mutate(undefined)}
                  disabled={isScanning || rescan.isPending || folders.length === 0}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isScanning || rescan.isPending ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {isScanning ? 'Rescanning...' : 'Rescan all'}
                </Button>
                <Button size="sm" variant="primary" onClick={() => setBrowserOpen(true)}>
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add local folder
                </Button>
              </div>
            </div>

            {foldersQuery.isLoading && (
              <div className="mt-4 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="flex items-center gap-4 py-4">
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-1/3 animate-pulse rounded bg-bg-elevated" />
                      <div className="h-3 w-2/3 animate-pulse rounded bg-bg-elevated" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {foldersQuery.isError && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-status-danger/30 py-3 text-sm text-status-danger">
                <span>
                  {foldersQuery.error instanceof Error
                    ? foldersQuery.error.message
                    : 'Unable to load registered folders.'}
                </span>
                <Button size="sm" variant="secondary" onClick={() => void foldersQuery.refetch()}>
                  Retry
                </Button>
              </div>
            )}

            {!foldersQuery.isLoading && !foldersQuery.isError && folders.length === 0 && (
              <EmptyState
                icon={FolderOpen}
                message="No lecture folders yet. Add a local folder, or connect Google Drive and select specific folders."
                actionLabel="Add local folder"
                onAction={() => setBrowserOpen(true)}
              />
            )}

            {!foldersQuery.isLoading && !foldersQuery.isError && folders.length > 0 && (
              <ul className="mt-4 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {folders.map((folder) => {
                  const isDrive = folder.sourceType === 'GDRIVE';
                  const rowSyncing =
                    (rescan.isPending && rescan.variables === folder.id) ||
                    (syncDriveRoot.isPending && syncDriveRoot.variables === folder.id);
                  const autoSyncPending =
                    updateDriveFolder.isPending &&
                    updateDriveFolder.variables?.rootId === folder.id;
                  const modePending =
                    updateFolder.isPending && updateFolder.variables?.id === folder.id;
                  const isMultiCourse = folder.folderMode === 'MULTI_COURSE';
                  const syncValues = DRIVE_SYNC_OPTIONS.map((option) => option.value);
                  const hasCustomInterval = !syncValues.includes(folder.autoSyncIntervalMins);
                  const metaDetails = [
                    folder.defaultExam,
                    folder.defaultSubject,
                    folder.defaultTeacher && folder.defaultTeacher !== 'Unknown'
                      ? folder.defaultTeacher
                      : null,
                  ].filter(Boolean);

                  return (
                    <li key={folder.id} className="flex items-start gap-3 py-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p
                            className="truncate text-sm font-medium text-text-primary"
                            title={folder.name}
                          >
                            {folder.name}
                          </p>
                          {!folder.isOnline && (
                            <span className="text-xs text-status-warning">
                              {isDrive ? 'Offline' : 'Drive offline'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-text-secondary">
                          <span className="inline-flex items-center gap-1.5">
                            {isDrive ? (
                              <Cloud className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <HardDrive className="h-3 w-3" aria-hidden="true" />
                            )}
                            {isDrive ? 'Google Drive' : 'Local'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{isMultiCourse ? 'Multi-course' : 'Single course'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {folder.playlistCount}{' '}
                            {folder.playlistCount === 1 ? 'topic' : 'topics'} ·{' '}
                            {folder.videoCount} {folder.videoCount === 1 ? 'video' : 'videos'}
                          </span>
                          {metaDetails.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{metaDetails.join(' · ')}</span>
                            </>
                          )}
                        </p>
                        <p
                          className="mt-0.5 truncate font-mono text-[11px] text-text-muted"
                          title={folder.absPath}
                        >
                          {isDrive
                            ? `${folder.driveAccountEmail ?? 'Google Drive'}${
                                folder.driveFolderId ? ` · ${folder.driveFolderId}` : ''
                              }`
                            : folder.absPath}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted">
                          <span>Scanned {formatTimestamp(folder.lastScannedAt)}</span>
                          {isDrive && (
                            <label className="inline-flex items-center gap-1.5">
                              <span>Auto-sync</span>
                              <Select
                                value={String(folder.autoSyncIntervalMins)}
                                onChange={(event) =>
                                  updateDriveFolder.mutate({
                                    rootId: folder.id,
                                    autoSyncIntervalMins: Number(event.target.value),
                                  })
                                }
                                disabled={autoSyncPending}
                                aria-label={`Auto-sync interval for ${folder.name}`}
                                title="Auto-sync interval"
                                className="h-7 w-auto px-2 text-[11px]"
                              >
                                {DRIVE_SYNC_OPTIONS.map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                                {hasCustomInterval && (
                                  <option value={folder.autoSyncIntervalMins}>
                                    {folder.autoSyncIntervalMins}m
                                  </option>
                                )}
                              </Select>
                              {autoSyncPending && (
                                <Loader2
                                  className="h-3 w-3 animate-spin text-text-muted"
                                  aria-hidden="true"
                                />
                              )}
                            </label>
                          )}
                          {modePending && (
                            <span className="inline-flex items-center gap-1">
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              Updating grouping...
                            </span>
                          )}
                        </div>
                      </div>

                      <DropdownMenu
                        ariaLabel={`Actions for ${folder.name}`}
                        items={[
                          {
                            label: rowSyncing ? 'Syncing...' : 'Sync now',
                            icon: RefreshCw,
                            disabled: rowSyncing,
                            onSelect: () => {
                              if (isDrive) {
                                syncDriveRoot.mutate(folder.id);
                              } else {
                                rescan.mutate(folder.id);
                              }
                            },
                          },
                          {
                            label: 'Switch mode',
                            icon: FolderOpen,
                            disabled: modePending,
                            onSelect: () =>
                              updateFolder.mutate({
                                id: folder.id,
                                payload: {
                                  folderMode: isMultiCourse ? 'SINGLE_COURSE' : 'MULTI_COURSE',
                                },
                              }),
                          },
                          {
                            label: 'Remove',
                            icon: Trash2,
                            danger: true,
                            onSelect: () => {
                              deleteFolder.reset();
                              setFolderToDelete(folder);
                            },
                          },
                        ]}
                      />
                    </li>
                  );
                })}
              </ul>
            )}

            {folderActionError && (
              <div className="mt-3 flex items-start gap-2 text-xs text-status-warning">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{folderActionError}</span>
              </div>
            )}
          </section>
        )}

        {tab === 'drive' && <GoogleDriveSettingsSection />}

        {tab === 'playback' && (
          <section aria-label="Playback defaults">
            {profilesQuery.isLoading && (
              <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex items-center justify-between gap-4 py-4">
                    <div className="space-y-2">
                      <div className="h-4 w-40 animate-pulse rounded bg-bg-elevated" />
                      <div className="h-3 w-56 animate-pulse rounded bg-bg-elevated" />
                    </div>
                    <div className="h-8 w-20 animate-pulse rounded-lg bg-bg-elevated" />
                  </div>
                ))}
              </div>
            )}

            {profilesQuery.isError && (
              <p className="border-y border-status-danger/30 py-3 text-sm text-status-danger">
                {profilesQuery.error instanceof Error
                  ? profilesQuery.error.message
                  : 'Unable to load profile settings.'}
              </p>
            )}

            {!profilesQuery.isLoading && !profilesQuery.isError && !activeProfile && (
              <EmptyState message="No active profile found. Create or select a profile from the top bar." />
            )}

            {!profilesQuery.isLoading && !profilesQuery.isError && activeProfile && (
              <>
                <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                  <SettingRow
                    label="Default playback speed"
                    description="Starting speed for newly opened lectures."
                  >
                    <Select
                      value={String(speedInput)}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        setSpeedInput(value);
                        patchAppState({ defaultPlaybackSpeed: value });
                      }}
                      disabled={!profileDetail || updateProfile.isPending}
                      aria-label="Default playback speed"
                      className="h-8 w-24 text-xs"
                    >
                      {PLAYBACK_SPEED_OPTIONS.map((speed) => (
                        <option key={speed} value={speed}>
                          {formatSpeed(speed)}
                        </option>
                      ))}
                    </Select>
                  </SettingRow>

                  <SettingRow
                    label="Autoplay next"
                    description="Continue to the next lecture automatically."
                  >
                    <Toggle
                      checked={autoplayInput}
                      onChange={(next) => {
                        setAutoplayInput(next);
                        patchAppState({ autoplayNext: next });
                      }}
                      label="Autoplay next lecture"
                    />
                  </SettingRow>

                  <SettingRow
                    label="Daily goal"
                    description="Minutes per day used by Home and Analytics."
                  >
                    <Input
                      id="settings-daily-goal"
                      type="number"
                      min={1}
                      max={1440}
                      value={goalInput}
                      onChange={(event) => setGoalInput(event.target.value)}
                      aria-label="Daily study goal in minutes"
                      className="h-8 w-24 font-mono tabular-nums"
                    />
                    <span className="text-xs text-text-secondary">min</span>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={handleSaveGoal}
                      loading={updateProfile.isPending}
                      disabled={!activeProfile}
                    >
                      Save
                    </Button>
                    {goalSaved && (
                      <span className="text-xs font-medium text-status-complete">Saved</span>
                    )}
                  </SettingRow>
                </div>

                <div className="mt-8">
                  <h2 className="text-sm font-semibold text-text-primary">
                    Skip silence defaults
                  </h2>
                  <p className="mt-1 text-xs text-text-secondary">
                    Fast-forward silent stretches and snap back on speech.
                  </p>

                  <div className="mt-3 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                    <SettingRow
                      label="Smart Silence Skipping"
                      description="Enabled by default on the player (D hotkey)."
                    >
                      <Toggle
                        checked={silenceEnabledInput}
                        onChange={(next) => {
                          setSilenceEnabledInput(next);
                          patchAppState({ skipSilenceEnabled: next });
                        }}
                        label="Enable Smart Silence Skipping by default"
                      />
                    </SettingRow>

                    <div className="py-4">
                      <div className="flex items-center justify-between gap-4">
                        <label htmlFor="settings-silence-threshold" className="text-sm font-medium text-text-primary">
                          Silence threshold
                        </label>
                        <span className="font-mono text-xs tabular-nums text-text-secondary">
                          {silenceThresholdInput} dB
                        </span>
                      </div>
                      <input
                        id="settings-silence-threshold"
                        type="range"
                        min={-55}
                        max={-15}
                        step={1}
                        value={silenceThresholdInput}
                        onChange={(event) => setSilenceThresholdInput(Number(event.target.value))}
                        onPointerUp={(event) =>
                          patchAppState({
                            skipSilenceThresholdDb: Number(event.currentTarget.value),
                          })
                        }
                        onKeyUp={(event) =>
                          patchAppState({
                            skipSilenceThresholdDb: Number(event.currentTarget.value),
                          })
                        }
                        onBlur={(event) =>
                          patchAppState({
                            skipSilenceThresholdDb: Number(event.currentTarget.value),
                          })
                        }
                        className="mt-2 w-full accent-accent-primary"
                      />
                    </div>

                    <div className="py-4">
                      <div className="flex items-center justify-between gap-4">
                        <label htmlFor="settings-silence-speed" className="text-sm font-medium text-text-primary">
                          Skip speed
                        </label>
                        <span className="font-mono text-xs tabular-nums text-text-secondary">
                          {formatSpeed(silenceSpeedInput)}
                        </span>
                      </div>
                      <input
                        id="settings-silence-speed"
                        type="range"
                        min={1.5}
                        max={4}
                        step={0.25}
                        value={silenceSpeedInput}
                        onChange={(event) => setSilenceSpeedInput(Number(event.target.value))}
                        onPointerUp={(event) =>
                          patchAppState({ skipSilenceSpeed: Number(event.currentTarget.value) })
                        }
                        onKeyUp={(event) =>
                          patchAppState({ skipSilenceSpeed: Number(event.currentTarget.value) })
                        }
                        onBlur={(event) =>
                          patchAppState({ skipSilenceSpeed: Number(event.currentTarget.value) })
                        }
                        className="mt-2 w-full accent-accent-primary"
                      />
                    </div>

                    <div className="py-4">
                      <div className="flex items-center justify-between gap-4">
                        <label htmlFor="settings-silence-delay" className="text-sm font-medium text-text-primary">
                          Trigger delay
                        </label>
                        <span className="font-mono text-xs tabular-nums text-text-secondary">
                          {silenceMinMsInput} ms
                        </span>
                      </div>
                      <input
                        id="settings-silence-delay"
                        type="range"
                        min={200}
                        max={1500}
                        step={50}
                        value={silenceMinMsInput}
                        onChange={(event) => setSilenceMinMsInput(Number(event.target.value))}
                        onPointerUp={(event) =>
                          patchAppState({ skipSilenceMinMs: Number(event.currentTarget.value) })
                        }
                        onKeyUp={(event) =>
                          patchAppState({ skipSilenceMinMs: Number(event.currentTarget.value) })
                        }
                        onBlur={(event) =>
                          patchAppState({ skipSilenceMinMs: Number(event.currentTarget.value) })
                        }
                        className="mt-2 w-full accent-accent-primary"
                      />
                    </div>
                  </div>
                </div>

                {goalError && <p className="mt-3 text-xs text-status-danger">{goalError}</p>}
              </>
            )}
          </section>
        )}

        {tab === 'backup' && (
          <section aria-label="Backup and sharing">
            <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              <SettingRow
                label="LAN sharing"
                description="Stream to a phone, tablet, or study partner on the same Wi-Fi with a QR code."
              >
                {health?.lanUrl && (
                  <span
                    className="max-w-56 truncate font-mono text-xs text-text-secondary"
                    title={health.lanUrl}
                  >
                    {health.lanUrl}
                  </span>
                )}
                <Button size="sm" variant="secondary" onClick={() => setLanShareOpen(true)}>
                  <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                  Show QR code
                </Button>
              </SettingRow>

              <SettingRow
                label="Export JSON backup"
                description="Playlist tags, progress, notes, and custom playlists for the active profile."
              >
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleExport()}
                  loading={exporting}
                  disabled={!activeProfile}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export backup
                </Button>
              </SettingRow>

              <SettingRow
                label="Import JSON backup"
                description="Matches lectures by file hash, then by file name."
              >
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => importInputRef.current?.click()}
                  loading={importProfile.isPending}
                  disabled={!activeProfile}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Import backup
                </Button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(event) => void handleImportFile(event)}
                  aria-label="Import PrepStream backup JSON"
                  className="sr-only"
                />
              </SettingRow>
            </div>

            {exportError && (
              <p className="mt-3 text-xs text-status-danger">{exportError}</p>
            )}
            {importError && (
              <p className="mt-3 text-xs text-status-danger">{importError}</p>
            )}
            {importSummary && (
              <div className="mt-4 text-xs leading-relaxed text-status-complete">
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
          </section>
        )}
      </div>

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
                {folderToDelete.sourceType === 'GDRIVE'
                  ? 'This removes the folder from your library. Files in Google Drive are never modified or deleted, and progress, history, and notes are kept.'
                  : 'This removes the folder from your library. Files on disk are never deleted, and progress, history, and notes are kept.'}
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
