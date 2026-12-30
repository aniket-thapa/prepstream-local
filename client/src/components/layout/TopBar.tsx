import { useState } from 'react';
import { Loader2, Menu, Play, Search, Wifi } from 'lucide-react';
import { useHealth, useSyncStatus } from '../../api/hooks';
import { useUiStore } from '../../store/uiStore';
import { LanShareQrModal } from '../share/LanShareQrModal';
import { ProfileSwitcherModal } from '../share/ProfileSwitcherModal';

export function TopBar() {
  const [lanShareOpen, setLanShareOpen] = useState(false);
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);
  const { data: health } = useHealth();
  const { data: syncStatus } = useSyncStatus();
  const isScanning = Boolean(syncStatus?.isScanning);
  const syncLabel = isScanning
    ? syncStatus && syncStatus.totalFiles > 0
      ? `Syncing ${syncStatus.processedFiles}/${syncStatus.totalFiles}`
      : 'Syncing'
    : 'Idle';
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const setMobileSidebarOpen = useUiStore((state) => state.setMobileSidebarOpen);
  const setCommandPaletteOpen = useUiStore((state) => state.setCommandPaletteOpen);
  const profile = health?.activeProfile;

  const handleMenuClick = () => {
    if (window.matchMedia('(min-width: 768px)').matches) {
      toggleSidebar();
    } else {
      setMobileSidebarOpen(true);
    }
  };

  return (
    <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-3 border-b border-border-subtle bg-bg-base px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={handleMenuClick}
          aria-label="Toggle navigation sidebar"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-primary text-white">
            <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
          </span>
          <span className="hidden text-[15px] font-semibold tracking-tight text-text-primary sm:inline">
            PrepStream
          </span>
        </div>
      </div>

      <div className="flex flex-1 justify-center">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="Global search (Ctrl+K)"
          aria-label="Global search"
          className="group flex h-9 w-full max-w-xl items-center gap-2.5 rounded-lg border border-border-subtle bg-bg-surface px-3 text-left text-sm text-text-muted transition-colors hover:border-bg-hover hover:bg-bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <Search className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
          <span className="hidden min-w-0 flex-1 truncate sm:inline">
            Search lectures, notes, teachers...
          </span>
          <span className="flex-1 sm:hidden">Search</span>
          <kbd className="hidden shrink-0 rounded-md border border-border-subtle bg-bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-text-secondary sm:inline">
            Ctrl K
          </kbd>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div
          className={`hidden items-center gap-2 rounded-full border px-2.5 py-1.5 text-xs sm:flex ${
            isScanning
              ? 'border-accent-primary/40 bg-accent-primary/10 text-accent-primary'
              : 'border-border-subtle bg-bg-surface text-text-secondary'
          }`}
          title={
            isScanning
              ? syncStatus?.currentItem
                ? `Indexing ${syncStatus.currentItem}`
                : 'Indexing local lecture folders'
              : 'Local library idle'
          }
        >
          {isScanning ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <span className="h-2 w-2 rounded-full bg-status-complete" aria-hidden="true" />
          )}
          <span className="font-mono font-medium tabular-nums">{syncLabel}</span>
        </div>

        <button
          type="button"
          onClick={() => setLanShareOpen(true)}
          title="Share on local Wi-Fi (LAN QR)"
          aria-label="LAN Share"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <Wifi className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setProfileSwitcherOpen(true)}
          title={profile ? `Profile: ${profile.name} — switch profile` : 'Switch profile'}
          aria-label="Active profile"
          className="flex items-center gap-2 rounded-full border border-border-subtle bg-bg-surface py-1 pl-1 pr-2.5 transition-colors hover:border-bg-hover hover:bg-bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white"
            style={{ backgroundColor: profile?.avatarColor ?? '#3B82F6' }}
          >
            {profile ? profile.name.charAt(0).toUpperCase() : 'D'}
          </span>
          <span className="hidden max-w-[96px] truncate text-xs font-medium text-text-primary sm:inline">
            {profile?.name ?? 'Default'}
          </span>
        </button>
      </div>

      <LanShareQrModal open={lanShareOpen} onClose={() => setLanShareOpen(false)} />
      <ProfileSwitcherModal
        open={profileSwitcherOpen}
        onClose={() => setProfileSwitcherOpen(false)}
      />
    </header>
  );
}
