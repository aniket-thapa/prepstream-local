import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Loader2, Menu, RefreshCw, Search, Wifi } from 'lucide-react';
import { useHealth, useSyncStatus } from '../../api/hooks';
import { useUiStore } from '../../store/uiStore';
import { IconButton } from '../ui/IconButton';
import { LanShareQrModal } from '../share/LanShareQrModal';
import { ProfileSwitcherModal } from '../share/ProfileSwitcherModal';

export function TopBar() {
  const [lanShareOpen, setLanShareOpen] = useState(false);
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);
  const { data: health } = useHealth();
  const { data: syncStatus } = useSyncStatus();
  const location = useLocation();
  const isWatchPage = location.pathname.startsWith('/watch/');
  const isScanning = Boolean(syncStatus?.isScanning);
  const syncTitle = isScanning
    ? syncStatus && syncStatus.totalFiles > 0
      ? `Syncing ${syncStatus.processedFiles}/${syncStatus.totalFiles}`
      : 'Syncing'
    : 'Library sync idle';
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const toggleWatchSidebar = useUiStore((state) => state.toggleWatchSidebar);
  const setMobileSidebarOpen = useUiStore((state) => state.setMobileSidebarOpen);
  const setCommandPaletteOpen = useUiStore((state) => state.setCommandPaletteOpen);
  const profile = health?.activeProfile;
  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  const handleMenuClick = () => {
    if (isWatchPage) {
      if (window.matchMedia('(min-width: 1280px)').matches) {
        toggleWatchSidebar();
      } else {
        setMobileSidebarOpen(true);
      }
      return;
    }
    if (window.matchMedia('(min-width: 768px)').matches) {
      toggleSidebar();
    } else {
      setMobileSidebarOpen(true);
    }
  };

  return (
    <header className="fixed inset-x-0 top-0 z-30 flex h-[52px] items-center gap-3 border-b border-border-subtle bg-bg-base px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-1.5">
        <IconButton
          aria-label="Toggle navigation sidebar"
          title="Toggle navigation sidebar"
          onClick={handleMenuClick}
        >
          <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
        </IconButton>

        <span className="hidden select-none text-[15px] font-semibold tracking-[-0.01em] text-text-primary sm:inline">
          PrepStream
        </span>
      </div>

      <div className="flex flex-1 justify-center">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="Global search (Ctrl+K)"
          aria-label="Global search"
          className="flex h-9 w-full max-w-md items-center gap-2.5 rounded-lg border border-border-subtle bg-bg-surface px-3 text-left text-sm text-text-muted transition-colors hover:border-border-strong hover:bg-bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <Search className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">Search...</span>
          <kbd className="hidden shrink-0 font-mono text-[11px] text-text-muted sm:inline">
            {isMac ? '⌘K' : 'Ctrl K'}
          </kbd>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <div
          role="status"
          aria-label={syncTitle}
          title={
            isScanning
              ? syncStatus?.currentItem
                ? `Indexing ${syncStatus.currentItem}`
                : 'Indexing local lecture folders'
              : 'Library sync idle'
          }
          className="flex h-9 w-9 items-center justify-center text-text-muted"
        >
          {isScanning ? (
            <Loader2 className="h-4 w-4 animate-spin text-text-secondary" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </div>

        <IconButton
          aria-label="LAN Share"
          title="Share on local Wi-Fi (LAN QR)"
          onClick={() => setLanShareOpen(true)}
        >
          <Wifi className="h-[18px] w-[18px]" aria-hidden="true" />
        </IconButton>

        <IconButton
          aria-label="Active profile"
          title={profile ? `Profile: ${profile.name} — switch profile` : 'Switch profile'}
          variant="secondary"
          className="rounded-full"
          onClick={() => setProfileSwitcherOpen(true)}
        >
          <span
            className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold text-white"
            style={{ backgroundColor: profile?.avatarColor ?? '#3B82F6' }}
          >
            {profile ? profile.name.charAt(0).toUpperCase() : 'D'}
          </span>
        </IconButton>
      </div>

      <LanShareQrModal open={lanShareOpen} onClose={() => setLanShareOpen(false)} />
      <ProfileSwitcherModal
        open={profileSwitcherOpen}
        onClose={() => setProfileSwitcherOpen(false)}
      />
    </header>
  );
}
