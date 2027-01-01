import { create } from 'zustand';

const SIDEBAR_STORAGE_KEY = 'prepstream.sidebarCollapsed';

function readCollapsedPreference(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
}

interface UiState {
  sidebarCollapsed: boolean;
  watchSidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  commandPaletteOpen: boolean;
  toggleSidebar: () => void;
  toggleWatchSidebar: () => void;
  setWatchSidebarCollapsed: (collapsed: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: readCollapsedPreference(),
  watchSidebarCollapsed: true,
  mobileSidebarOpen: false,
  commandPaletteOpen: false,
  toggleSidebar: () =>
    set((state) => {
      const next = !state.sidebarCollapsed;
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      return { sidebarCollapsed: next };
    }),
  toggleWatchSidebar: () =>
    set((state) => ({ watchSidebarCollapsed: !state.watchSidebarCollapsed })),
  setWatchSidebarCollapsed: (collapsed) => set({ watchSidebarCollapsed: collapsed }),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
}));
