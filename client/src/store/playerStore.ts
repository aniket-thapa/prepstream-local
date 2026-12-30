import { create } from 'zustand';

interface PlayerState {
  activeVideoId: string | null;
  activePlaylistId: string | null;
  playbackRate: number;
  theaterMode: boolean;
  setActiveMedia: (videoId: string | null, playlistId: string | null) => void;
  setPlaybackRate: (speed: number) => void;
  setTheaterMode: (enabled: boolean) => void;
  toggleTheaterMode: () => void;
}

function clampSpeed(speed: number): number {
  if (!Number.isFinite(speed)) {
    return 1;
  }
  return Math.min(4, Math.max(0.25, Math.round(speed * 100) / 100));
}

export const usePlayerStore = create<PlayerState>((set) => ({
  activeVideoId: null,
  activePlaylistId: null,
  playbackRate: 1,
  theaterMode: false,
  setActiveMedia: (videoId, playlistId) =>
    set({ activeVideoId: videoId, activePlaylistId: playlistId }),
  setPlaybackRate: (speed) => set({ playbackRate: clampSpeed(speed) }),
  setTheaterMode: (enabled) => set({ theaterMode: enabled }),
  toggleTheaterMode: () => set((state) => ({ theaterMode: !state.theaterMode })),
}));
