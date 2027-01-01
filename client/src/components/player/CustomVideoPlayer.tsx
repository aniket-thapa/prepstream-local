import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  FastForward,
  Gauge,
  Keyboard,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  StickyNote,
  Volume1,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { api, getStoredProfileId } from '../../api/client';
import { invalidateMediaProgressQueries } from '../../api/hooks';
import type { ProgressResponse, VideoDetail } from '../../api/types';
import { useSilenceSkipper } from '../../hooks/useSilenceSkipper';
import { usePlayerStore } from '../../store/playerStore';
import { formatSpeed, formatTime } from '../../utils/format';
import { ABLoopBar } from './ABLoopBar';
import {
  DynamicSpeedPopover,
  type SilenceSettingsPatch,
  type SilenceSettingsView,
} from './DynamicSpeedPopover';
import { ShortcutsModal } from './ShortcutsModal';
import { SpeedMenu } from './SpeedMenu';

export interface CustomVideoPlayerHandle {
  seekTo: (seconds: number, options?: { play?: boolean }) => void;
  getCurrentTime: () => number;
  play: () => void;
  pause: () => void;
  openShortcuts: () => void;
}

export interface PlayerNoteMarker {
  id: string;
  timestampSec: number;
  title: string;
  tag: string;
}

interface CustomVideoPlayerProps {
  video: VideoDetail;
  notes: PlayerNoteMarker[];
  nextVideo: { id: string; title: string; topicTitle?: string } | null;
  prevVideo: { id: string; title: string; topicTitle?: string } | null;
  onNext: (autoplay: boolean) => void;
  onPrev: () => void;
  onSpeedChange: (speed: number) => void;
  onRequestNote: (timestampSec: number) => void;
  theaterMode: boolean;
  onToggleTheater: () => void;
  initialPositionSec: number;
  autoPlay?: boolean;
  autoplayNext?: boolean;
  silenceSettings: SilenceSettingsView;
  onSilenceChange: (patch: SilenceSettingsPatch) => void;
}

type RippleKind =
  | 'play'
  | 'pause'
  | 'forward'
  | 'back'
  | 'volume'
  | 'mute'
  | 'speed'
  | 'loopA'
  | 'loopB'
  | 'fullscreen'
  | 'pip'
  | 'theater'
  | 'note'
  | 'next'
  | 'prev'
  | 'silence';

interface RippleState {
  id: number;
  kind: RippleKind;
  label?: string;
}

interface PlayerActions {
  togglePlay: () => void;
  seekBy: (delta: number) => void;
  seekTo: (seconds: number) => void;
  adjustVolume: (delta: number) => void;
  toggleMute: () => void;
  toggleFullscreen: () => void;
  toggleTheater: () => void;
  togglePip: () => void;
  changeSpeed: (delta: number) => void;
  setPlaybackSpeed: (speed: number) => void;
  jumpPercent: (percent: number) => void;
  setLoopA: () => void;
  setLoopB: () => void;
  clearLoop: () => void;
  toggleShortcuts: () => void;
  closeShortcuts: () => void;
  requestNote: () => void;
  goNext: () => void;
  goPrev: () => void;
  toggleSilence: () => void;
  hasNext: boolean;
  hasPrev: boolean;
  shortcutsOpen: boolean;
  hasLoop: boolean;
}

const NOTE_TAG_COLORS: Record<string, string> = {
  FORMULA: 'var(--tag-formula)',
  DOUBT: 'var(--tag-doubt)',
  PYQ: 'var(--tag-pyq)',
  TRICK: 'var(--status-complete)',
  REVISION: 'var(--accent-primary)',
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function RippleContent({ ripple }: { ripple: RippleState }) {
  switch (ripple.kind) {
    case 'play':
      return <Play className="h-8 w-8" fill="currentColor" aria-hidden="true" />;
    case 'pause':
      return <Pause className="h-8 w-8" fill="currentColor" aria-hidden="true" />;
    case 'forward':
      return (
        <>
          <FastForward className="h-7 w-7" aria-hidden="true" />
          <span className="font-mono text-xs tabular-nums">{ripple.label ?? '+10s'}</span>
        </>
      );
    case 'back':
      return (
        <>
          <RotateCcw className="h-7 w-7" aria-hidden="true" />
          <span className="font-mono text-xs tabular-nums">{ripple.label ?? '-10s'}</span>
        </>
      );
    case 'volume':
      return (
        <>
          <Volume2 className="h-7 w-7" aria-hidden="true" />
          <span className="font-mono text-xs tabular-nums">{ripple.label ?? ''}</span>
        </>
      );
    case 'mute':
      return (
        <>
          <VolumeX className="h-7 w-7" aria-hidden="true" />
          <span className="font-mono text-xs tabular-nums">{ripple.label ?? 'Muted'}</span>
        </>
      );
    case 'speed':
      return (
        <>
          <Gauge className="h-7 w-7" aria-hidden="true" />
          <span className="font-mono text-xs tabular-nums">{ripple.label ?? ''}</span>
        </>
      );
    case 'loopA':
      return (
        <>
          <span className="font-mono text-sm font-semibold">A</span>
          <span className="font-mono text-[10px] tabular-nums">{ripple.label ?? ''}</span>
        </>
      );
    case 'loopB':
      return (
        <>
          <span className="font-mono text-sm font-semibold">B</span>
          <span className="font-mono text-[10px] tabular-nums">{ripple.label ?? ''}</span>
        </>
      );
    case 'fullscreen':
      return <Maximize className="h-7 w-7" aria-hidden="true" />;
    case 'theater':
      return <span className="text-[10px] font-semibold">Theater</span>;
    case 'pip':
      return (
        <>
          <PictureInPicture2 className="h-7 w-7" aria-hidden="true" />
          {ripple.label && <span className="text-[10px]">{ripple.label}</span>}
        </>
      );
    case 'note':
      return (
        <>
          <StickyNote className="h-7 w-7" aria-hidden="true" />
          <span className="font-mono text-xs tabular-nums">{ripple.label ?? 'Note'}</span>
        </>
      );
    case 'next':
      return <SkipForward className="h-7 w-7" aria-hidden="true" />;
    case 'prev':
      return <SkipBack className="h-7 w-7" aria-hidden="true" />;
    case 'silence':
      return (
        <>
          <Zap className="h-7 w-7" aria-hidden="true" />
          <span className="max-w-[190px] text-center font-mono text-[10px] tabular-nums">
            {ripple.label ?? 'Skip Silence'}
          </span>
        </>
      );
    default:
      return null;
  }
}

export const CustomVideoPlayer = forwardRef<CustomVideoPlayerHandle, CustomVideoPlayerProps>(
  function CustomVideoPlayer(
    {
      video,
      notes,
      nextVideo,
      prevVideo,
      onNext,
      onPrev,
      onSpeedChange,
      onRequestNote,
      theaterMode,
      onToggleTheater,
      initialPositionSec,
      autoPlay = false,
      autoplayNext = true,
      silenceSettings,
      onSilenceChange,
    },
    ref,
  ) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const timelineRef = useRef<HTMLDivElement>(null);

    const useDirectSource = video.isBrowserCompatible || video.hasOptimizedCopy;
    const directRef = useRef(useDirectSource);
    directRef.current = useDirectSource;
    const previousDirectRef = useRef(useDirectSource);

    const speed = usePlayerStore((state) => state.playbackRate);
    const {
      isSkipping: silenceSkipping,
      sessionSavedSec,
      getLiveDb,
      consumeUnsavedDeltaSec,
    } = useSilenceSkipper({
      videoRef,
      enabled: silenceSettings.enabled,
      skipSpeed: silenceSettings.skipSpeed,
      thresholdDb: silenceSettings.thresholdDb,
      minSilenceMs: silenceSettings.minSilenceMs,
      baseSpeed: speed,
    });

    const [isPlaying, setIsPlaying] = useState(false);
    const isPlayingRef = useRef(false);
    const [metaDuration, setMetaDuration] = useState(0);
    const effectiveDuration = video.durationSec > 0 ? video.durationSec : metaDuration;
    const durationRef = useRef(effectiveDuration);
    durationRef.current = effectiveDuration;

    const [virtualTime, setVirtualTime] = useState(0);
    const [bufferedEnd, setBufferedEnd] = useState(0);
    const [volume, setVolume] = useState(1);
    const [muted, setMuted] = useState(false);
    const [controlsVisible, setControlsVisible] = useState(true);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [pipActive, setPipActive] = useState(false);
    const [loopA, setLoopAValue] = useState<number | null>(null);
    const [loopB, setLoopBValue] = useState<number | null>(null);
    const loopARef = useRef<number | null>(null);
    loopARef.current = loopA;
    const loopBRef = useRef<number | null>(null);
    loopBRef.current = loopB;
    const [shortcutsOpen, setShortcutsOpen] = useState(false);
    const shortcutsOpenRef = useRef(false);
    shortcutsOpenRef.current = shortcutsOpen;
    const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
    const [dynamicPopoverOpen, setDynamicPopoverOpen] = useState(false);
    const [ripple, setRipple] = useState<RippleState | null>(null);
    const [endedOverlay, setEndedOverlay] = useState<{ remaining: number } | null>(null);
    const [isEnded, setIsEnded] = useState(false);
    const [resumeToast, setResumeToast] = useState<number | null>(null);
    const [dragTime, setDragTime] = useState<number | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [driveOffline, setDriveOffline] = useState(false);
    const [driveAuthError, setDriveAuthError] = useState(false);
    const durationBackfillRequestedRef = useRef(false);

    const streamOffsetRef = useRef(0);
    const pendingSeekRef = useRef<number | null>(null);
    const shouldPlayAfterLoadRef = useRef(Boolean(autoPlay));
    const initialLoadHandledRef = useRef(false);
    const unmountedRef = useRef(false);
    const queryClient = useQueryClient();
    const hasLoadedRef = useRef(false);
    const lastKnownTimeRef = useRef(Math.max(0, initialPositionSec));
    const progressAnchorRef = useRef<number | null>(null);
    const wasCompletedRef = useRef(Boolean(video.progress?.isCompleted));
    const videoIdRef = useRef(video.id);
    videoIdRef.current = video.id;

    const hideTimerRef = useRef<number | null>(null);
    const rippleTimeoutRef = useRef<number | null>(null);
    const rippleIdRef = useRef(0);
    const singleTapTimerRef = useRef<number | null>(null);
    const lastTapRef = useRef<{ time: number; x: number } | null>(null);
    const lastTouchAtRef = useRef(0);
    const draggingRef = useRef(false);

    const onSpeedChangeRef = useRef(onSpeedChange);
    onSpeedChangeRef.current = onSpeedChange;
    const onRequestNoteRef = useRef(onRequestNote);
    onRequestNoteRef.current = onRequestNote;
    const onNextRef = useRef(onNext);
    onNextRef.current = onNext;
    const onPrevRef = useRef(onPrev);
    onPrevRef.current = onPrev;
    const onToggleTheaterRef = useRef(onToggleTheater);
    onToggleTheaterRef.current = onToggleTheater;
    const nextVideoRef = useRef(nextVideo);
    nextVideoRef.current = nextVideo;
    const prevVideoRef = useRef(prevVideo);
    prevVideoRef.current = prevVideo;
    const autoplayNextRef = useRef(autoplayNext);
    autoplayNextRef.current = autoplayNext;
    const onSilenceChangeRef = useRef(onSilenceChange);
    onSilenceChangeRef.current = onSilenceChange;
    const silenceSettingsRef = useRef(silenceSettings);
    silenceSettingsRef.current = silenceSettings;

    const clearHideTimer = useCallback(() => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    }, []);

    const showRipple = useCallback((kind: RippleKind, label?: string) => {
      rippleIdRef.current += 1;
      setRipple({ id: rippleIdRef.current, kind, label });
      if (rippleTimeoutRef.current !== null) {
        window.clearTimeout(rippleTimeoutRef.current);
      }
      rippleTimeoutRef.current = window.setTimeout(() => {
        setRipple(null);
        rippleTimeoutRef.current = null;
      }, 650);
    }, []);

    const scheduleHide = useCallback(() => {
      clearHideTimer();
      if (
        isPlayingRef.current &&
        !shortcutsOpenRef.current &&
        !speedMenuOpen &&
        !dynamicPopoverOpen &&
        !endedOverlay
      ) {
        hideTimerRef.current = window.setTimeout(() => {
          setControlsVisible(false);
          hideTimerRef.current = null;
        }, 2500);
      }
    }, [clearHideTimer, dynamicPopoverOpen, endedOverlay, speedMenuOpen]);

    const showControls = useCallback(() => {
      setControlsVisible(true);
      scheduleHide();
    }, [scheduleHide]);

    const computeVirtualTime = useCallback(() => {
      const el = videoRef.current;
      if (!el) return 0;
      return directRef.current ? el.currentTime : streamOffsetRef.current + el.currentTime;
    }, []);

    const consumeWatchedDelta = useCallback((keepAnchor: boolean) => {
      const now = Date.now();
      const anchor = progressAnchorRef.current;
      let delta = 0;
      if (anchor !== null) {
        delta = Math.min(10, Math.max(0, (now - anchor) / 1000));
        progressAnchorRef.current = keepAnchor ? now : null;
      }
      return Math.round(delta * 1000) / 1000;
    }, []);

    const sendProgress = useCallback(
      (
        positionSec: number,
        watchedDeltaSec: number,
        options: { invalidate?: boolean } = {},
      ) => {
        if (!hasLoadedRef.current) {
          return;
        }
        const silenceSavedDeltaSec = Math.max(0, consumeUnsavedDeltaSec());
        const payload = {
          videoId: videoIdRef.current,
          lastPositionSec: Math.max(0, Number.isFinite(positionSec) ? positionSec : 0),
          watchedDeltaSec: Math.max(0, watchedDeltaSec),
          ...(silenceSavedDeltaSec > 0 ? { silenceSavedDeltaSec } : {}),
        };
        void api
          .post<ProgressResponse>('/api/progress', payload)
          .then((response) => {
            if (response.progress?.isCompleted && !wasCompletedRef.current) {
              wasCompletedRef.current = true;
              invalidateMediaProgressQueries(queryClient);
              return;
            }
            if (options.invalidate) {
              invalidateMediaProgressQueries(queryClient);
            }
          })
          .catch(() => undefined);
      },
      [consumeUnsavedDeltaSec, queryClient],
    );

    const sendBeaconProgress = useCallback(() => {
      if (!hasLoadedRef.current) {
        return;
      }
      const el = videoRef.current;
      if (!el) {
        return;
      }
      const current = computeVirtualTime();
      lastKnownTimeRef.current = current;
      const delta = consumeWatchedDelta(progressAnchorRef.current !== null);
      const silenceSavedDeltaSec = Math.max(0, consumeUnsavedDeltaSec());
      const payload = {
        videoId: videoIdRef.current,
        lastPositionSec: Math.max(0, current),
        watchedDeltaSec: delta,
        ...(silenceSavedDeltaSec > 0 ? { silenceSavedDeltaSec } : {}),
        profileId: getStoredProfileId() ?? undefined,
      };
      const body = JSON.stringify(payload);
      let sent = false;
      try {
        const blob = new Blob([body], { type: 'application/json' });
        sent = navigator.sendBeacon('/api/progress/beacon', blob);
      } catch {
        sent = false;
      }
      if (!sent) {
        void fetch('/api/progress/beacon', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          keepalive: true,
        }).catch(() => undefined);
      }
    }, [computeVirtualTime, consumeUnsavedDeltaSec, consumeWatchedDelta]);

    const updateBufferedState = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      let end = 0;
      try {
        for (let index = 0; index < el.buffered.length; index += 1) {
          end = Math.max(end, el.buffered.end(index));
        }
      } catch {
        end = 0;
      }
      const virtualEnd = directRef.current ? end : streamOffsetRef.current + end;
      setBufferedEnd(Number.isFinite(virtualEnd) ? virtualEnd : 0);
    }, []);

    const seekTo = useCallback(
      (rawSeconds: number, options?: { play?: boolean }) => {
        const el = videoRef.current;
        if (!el) return;
        const maxDuration = durationRef.current > 0 ? durationRef.current : Number.MAX_SAFE_INTEGER;
        const safeSeconds = Number.isFinite(rawSeconds) ? rawSeconds : 0;
        const target = Math.min(Math.max(0, safeSeconds), maxDuration);

        setDragTime(null);
        setIsEnded(false);
        setEndedOverlay(null);
        setLoadError(null);
        lastKnownTimeRef.current = target;

        if (directRef.current) {
          streamOffsetRef.current = 0;
          if (el.readyState < 1) {
            pendingSeekRef.current = target;
          } else {
            try {
              el.currentTime = target;
            } catch {
              // Ignore transient seek failures before metadata loads.
            }
          }
          setVirtualTime(target);
          if (options?.play) {
            void el.play().catch(() => undefined);
          }
        } else {
          const shouldPlay = options?.play ?? (!el.paused || isPlayingRef.current);
          streamOffsetRef.current = target;
          setVirtualTime(target);
          shouldPlayAfterLoadRef.current = shouldPlay;
          el.src = `/api/stream/transcode/${video.id}?start=${target.toFixed(3)}`;
          el.load();
        }
        showControls();
      },
      [showControls, video.id],
    );

    const seekBy = useCallback(
      (delta: number) => {
        const current = computeVirtualTime();
        seekTo(current + delta);
        showRipple(delta >= 0 ? 'forward' : 'back', `${delta > 0 ? '+' : ''}${Math.round(delta)}s`);
      },
      [computeVirtualTime, seekTo, showRipple],
    );

    const play = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      setEndedOverlay(null);
      setIsEnded(false);
      void el.play().catch(() => undefined);
      showControls();
    }, [showControls]);

    const pause = useCallback(() => {
      videoRef.current?.pause();
      showControls();
    }, [showControls]);

    const togglePlay = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      if (el.paused) {
        if (el.ended) {
          seekTo(0, { play: true });
        } else {
          void el.play().catch(() => undefined);
        }
        showRipple('play');
      } else {
        el.pause();
        showRipple('pause');
      }
      showControls();
    }, [seekTo, showControls, showRipple]);

    const applyPitchPreservedSpeed = useCallback((nextSpeed: number) => {
      const clamped = Math.min(4, Math.max(0.25, Math.round(nextSpeed * 100) / 100));
      const el = videoRef.current;
      if (el) {
        try {
          el.playbackRate = clamped;
          el.preservesPitch = true;
          (
            el as HTMLVideoElement & { webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean }
          ).webkitPreservesPitch = true;
          (
            el as HTMLVideoElement & { mozPreservesPitch?: boolean }
          ).mozPreservesPitch = true;
        } catch {
          // Ignore playbackRate assignment failures before media is ready.
        }
      }
      usePlayerStore.getState().setPlaybackRate(clamped);
      onSpeedChangeRef.current(clamped);
      return clamped;
    }, []);

    const setPlaybackSpeed = useCallback(
      (nextSpeed: number) => {
        const clamped = applyPitchPreservedSpeed(nextSpeed);
        showRipple('speed', formatSpeed(clamped));
        showControls();
      },
      [applyPitchPreservedSpeed, showControls, showRipple],
    );

    const changeSpeed = useCallback(
      (delta: number) => {
        const current = usePlayerStore.getState().playbackRate;
        setPlaybackSpeed(current + delta);
      },
      [setPlaybackSpeed],
    );

    const adjustVolume = useCallback(
      (delta: number) => {
        const el = videoRef.current;
        if (!el) return;
        const next = clamp01(Math.round((el.volume + delta) * 100) / 100);
        el.volume = next;
        setVolume(next);
        if (next > 0 && el.muted) {
          el.muted = false;
          setMuted(false);
        }
        showRipple('volume', `${Math.round(next * 100)}%`);
        showControls();
      },
      [showControls, showRipple],
    );

    const toggleMute = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      const next = !el.muted;
      el.muted = next;
      setMuted(next);
      showRipple('mute', next ? 'Muted' : 'Unmuted');
      showControls();
    }, [showControls, showRipple]);

    const toggleFullscreen = useCallback(() => {
      const run = async () => {
        try {
          if (!document.fullscreenElement) {
            await containerRef.current?.requestFullscreen();
          } else {
            await document.exitFullscreen();
          }
        } catch {
          showRipple('fullscreen', 'Unavailable');
        }
      };
      void run();
      showRipple('fullscreen');
      showControls();
    }, [showControls, showRipple]);

    const togglePip = useCallback(() => {
      const run = async () => {
        const el = videoRef.current;
        if (!el) return;
        try {
          if (document.pictureInPictureElement === el) {
            await document.exitPictureInPicture();
          } else if (document.pictureInPictureEnabled) {
            await el.requestPictureInPicture();
          } else {
            showRipple('pip', 'Unavailable');
          }
        } catch {
          showRipple('pip', 'Unavailable');
        }
      };
      void run();
      showControls();
    }, [showControls, showRipple]);

    const setLoopA = useCallback(() => {
      const current = computeVirtualTime();
      setLoopAValue(current);
      loopARef.current = current;
      if (loopBRef.current !== null && loopBRef.current <= current) {
        setLoopBValue(null);
        loopBRef.current = null;
      }
      showRipple('loopA', formatTime(current));
      showControls();
    }, [computeVirtualTime, showControls, showRipple]);

    const setLoopB = useCallback(() => {
      const current = computeVirtualTime();
      const a = loopARef.current;
      if (a === null) {
        showRipple('loopB', 'Set A first');
        showControls();
        return;
      }
      if (current <= a + 0.25) {
        showRipple('loopB', 'B must be after A');
        showControls();
        return;
      }
      setLoopBValue(current);
      loopBRef.current = current;
      showRipple('loopB', formatTime(current));
      showControls();
    }, [computeVirtualTime, showControls, showRipple]);

    const clearLoop = useCallback(() => {
      setLoopAValue(null);
      setLoopBValue(null);
      loopARef.current = null;
      loopBRef.current = null;
      showControls();
    }, [showControls]);

    const jumpPercent = useCallback(
      (percent: number) => {
        const duration = durationRef.current;
        if (duration <= 0) return;
        seekTo((duration * percent) / 100);
      },
      [seekTo],
    );

    const requestNote = useCallback(() => {
      const current = computeVirtualTime();
      videoRef.current?.pause();
      setControlsVisible(true);
      onRequestNoteRef.current(Math.max(0, Math.floor(current)));
      showRipple('note', formatTime(current));
    }, [computeVirtualTime, showRipple]);

    const toggleShortcuts = useCallback(() => {
      setShortcutsOpen((value) => !value);
      setControlsVisible(true);
    }, []);

    const closeShortcuts = useCallback(() => {
      setShortcutsOpen(false);
    }, []);

    const goNext = useCallback(() => {
      if (!nextVideoRef.current) return;
      onNextRef.current(true);
      showRipple('next');
    }, [showRipple]);

    const goPrev = useCallback(() => {
      if (!prevVideoRef.current) return;
      onPrevRef.current();
      showRipple('prev');
    }, [showRipple]);

    const toggleSilence = useCallback(() => {
      const next = !silenceSettingsRef.current.enabled;
      onSilenceChangeRef.current({ enabled: next });
      const base = usePlayerStore.getState().playbackRate;
      const skip = Math.min(4, Math.max(silenceSettingsRef.current.skipSpeed, base));
      showRipple(
        'silence',
        next ? `Skip Silence: ON (${formatSpeed(skip)})` : 'Skip Silence: OFF',
      );
      showControls();
    }, [showControls, showRipple]);

    const handleSpeedMenuOpenChange = useCallback((open: boolean) => {
      setSpeedMenuOpen(open);
    }, []);

    const handleDynamicPopoverOpenChange = useCallback((open: boolean) => {
      setDynamicPopoverOpen(open);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        seekTo: (seconds, options) => seekTo(seconds, options),
        getCurrentTime: computeVirtualTime,
        play: () => {
          const el = videoRef.current;
          if (!el) return;
          void el.play().catch(() => undefined);
        },
        pause: () => {
          videoRef.current?.pause();
        },
        openShortcuts: () => {
          setShortcutsOpen(true);
        },
      }),
      [computeVirtualTime, seekTo],
    );

    // Mount/load source for the current video.
    useEffect(() => {
      const el = videoRef.current;
      if (!el) return;
      unmountedRef.current = false;
      setLoadError(null);
      setDriveOffline(false);
      setDriveAuthError(false);
      durationBackfillRequestedRef.current = false;
      setIsEnded(false);
      setEndedOverlay(null);
      setResumeToast(null);
      setLoopAValue(null);
      setLoopBValue(null);
      setMetaDuration(0);
      setBufferedEnd(0);
      initialLoadHandledRef.current = false;
      hasLoadedRef.current = false;
      progressAnchorRef.current = null;
      lastKnownTimeRef.current = Math.max(0, initialPositionSec);
      wasCompletedRef.current = Boolean(video.progress?.isCompleted);
      shouldPlayAfterLoadRef.current = Boolean(autoPlay);

      const startAt = Math.max(0, initialPositionSec);
      if (useDirectSource) {
        streamOffsetRef.current = 0;
        pendingSeekRef.current = startAt > 1 ? startAt : null;
        el.src = `/api/stream/video/${video.id}`;
      } else {
        streamOffsetRef.current = startAt;
        pendingSeekRef.current = null;
        el.src = `/api/stream/transcode/${video.id}?start=${startAt.toFixed(3)}`;
      }
      setVirtualTime(startAt);
      el.load();

      return () => {
        clearHideTimer();
        if (rippleTimeoutRef.current !== null) {
          window.clearTimeout(rippleTimeoutRef.current);
          rippleTimeoutRef.current = null;
        }
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        try {
          el.pause();
          el.removeAttribute('src');
          el.load();
        } catch {
          // Element already detached.
        }
      };
      // This effect intentionally runs once per mounted player (WatchPage keys by video id).
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [video.id]);

    const handleRetryStream = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      const current = Math.max(0, lastKnownTimeRef.current);
      setLoadError(null);
      setDriveOffline(false);
      setDriveAuthError(false);
      hasLoadedRef.current = false;
      initialLoadHandledRef.current = true;
      shouldPlayAfterLoadRef.current = true;
      if (useDirectSource) {
        streamOffsetRef.current = 0;
        pendingSeekRef.current = current > 1 ? current : null;
        el.src = `/api/stream/video/${video.id}`;
      } else {
        streamOffsetRef.current = current;
        pendingSeekRef.current = null;
        el.src = `/api/stream/transcode/${video.id}?start=${current.toFixed(3)}`;
      }
      setVirtualTime(current);
      el.load();
      void el.play().catch(() => undefined);
    }, [useDirectSource, video.id]);

    useEffect(() => {
      return () => {
        unmountedRef.current = true;
      };
    }, []);

    // Throttled 5-second progress heartbeat while playing.
    useEffect(() => {
      const timer = window.setInterval(() => {
        if (!isPlayingRef.current || !hasLoadedRef.current) {
          return;
        }
        const el = videoRef.current;
        if (!el || el.paused || el.ended) {
          return;
        }
        const current = computeVirtualTime();
        lastKnownTimeRef.current = current;
        const delta = consumeWatchedDelta(true);
        sendProgress(current, delta);
      }, 5_000);
      return () => window.clearInterval(timer);
    }, [computeVirtualTime, consumeWatchedDelta, sendProgress]);

    // Bulletproof tab-close / background saves using navigator.sendBeacon.
    useEffect(() => {
      const onVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          sendBeaconProgress();
        }
      };
      const onPageHide = () => {
        sendBeaconProgress();
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('pagehide', onPageHide);
      return () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('pagehide', onPageHide);
      };
    }, [sendBeaconProgress]);

    // Flush final position immediately when navigating away from the Watch page.
    useEffect(() => {
      return () => {
        if (!hasLoadedRef.current) {
          return;
        }
        const delta = consumeWatchedDelta(false);
        const silenceSavedDeltaSec = Math.max(0, consumeUnsavedDeltaSec());
        const position = Math.max(0, lastKnownTimeRef.current);
        if (position > 0 || delta > 0 || silenceSavedDeltaSec > 0) {
          void api
            .post('/api/progress', {
              videoId: videoIdRef.current,
              lastPositionSec: position,
              watchedDeltaSec: delta,
              ...(silenceSavedDeltaSec > 0 ? { silenceSavedDeltaSec } : {}),
            })
            .catch(() => undefined);
        }
      };
    }, [consumeUnsavedDeltaSec, consumeWatchedDelta]);

    // Seamlessly switch from live transcode to fast-start optimized MP4 when ready.
    useEffect(() => {
      if (previousDirectRef.current === useDirectSource) {
        return;
      }
      const el = videoRef.current;
      if (!el) return;
      const current = computeVirtualTime();
      const wasPlaying = !el.paused || isPlayingRef.current;
      previousDirectRef.current = useDirectSource;
      if (useDirectSource) {
        streamOffsetRef.current = 0;
        pendingSeekRef.current = current > 0.5 ? current : null;
        shouldPlayAfterLoadRef.current = wasPlaying;
        initialLoadHandledRef.current = true;
        setLoadError(null);
        el.src = `/api/stream/video/${video.id}`;
        el.load();
      }
    }, [computeVirtualTime, useDirectSource, video.id]);

    // Enforce pitch-preserved playbackRate whenever speed state changes.
    useEffect(() => {
      const el = videoRef.current;
      if (!el) return;
      const clamped = Math.min(4, Math.max(0.25, speed));
      try {
        el.playbackRate = clamped;
        el.preservesPitch = true;
        (
          el as HTMLVideoElement & { webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean }
        ).webkitPreservesPitch = true;
        (
          el as HTMLVideoElement & { mozPreservesPitch?: boolean }
        ).mozPreservesPitch = true;
      } catch {
        // Ignore before metadata is loaded.
      }
    }, [speed]);

    // Keep controls visible while paused and auto-hide after 2.5s of inactivity while playing.
    useEffect(() => {
      if (!isPlaying) {
        clearHideTimer();
        setControlsVisible(true);
      } else {
        scheduleHide();
      }
      return () => clearHideTimer();
    }, [clearHideTimer, isPlaying, scheduleHide]);

    useEffect(() => {
      if (shortcutsOpen || speedMenuOpen || dynamicPopoverOpen || endedOverlay) {
        clearHideTimer();
        setControlsVisible(true);
      } else if (isPlayingRef.current) {
        scheduleHide();
      }
    }, [
      clearHideTimer,
      dynamicPopoverOpen,
      endedOverlay,
      scheduleHide,
      shortcutsOpen,
      speedMenuOpen,
    ]);

    useEffect(() => {
      const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
      document.addEventListener('fullscreenchange', onFullscreenChange);
      return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
    }, []);

    useEffect(() => {
      const el = videoRef.current;
      if (!el) return;
      const onEnterPip = () => setPipActive(true);
      const onLeavePip = () => setPipActive(false);
      el.addEventListener('enterpictureinpicture', onEnterPip);
      el.addEventListener('leavepictureinpicture', onLeavePip);
      return () => {
        el.removeEventListener('enterpictureinpicture', onEnterPip);
        el.removeEventListener('leavepictureinpicture', onLeavePip);
      };
    }, []);

    useEffect(() => {
      if (resumeToast === null) {
        return;
      }
      const timer = window.setTimeout(() => setResumeToast(null), 3000);
      return () => window.clearTimeout(timer);
    }, [resumeToast]);

    // Auto-next countdown.
    useEffect(() => {
      if (!endedOverlay) {
        return;
      }
      if (endedOverlay.remaining <= 0) {
        setEndedOverlay(null);
        onNextRef.current(true);
        return;
      }
      const timer = window.setTimeout(() => {
        setEndedOverlay((previous) =>
          previous ? { remaining: previous.remaining - 1 } : null,
        );
      }, 1000);
      return () => window.clearTimeout(timer);
    }, [endedOverlay]);

    const actionsRef = useRef<PlayerActions>({
      togglePlay,
      seekBy,
      seekTo: (seconds) => seekTo(seconds),
      adjustVolume,
      toggleMute,
      toggleFullscreen,
      toggleTheater: () => undefined,
      togglePip,
      changeSpeed,
      setPlaybackSpeed,
      jumpPercent,
      setLoopA,
      setLoopB,
      clearLoop,
      toggleShortcuts,
      closeShortcuts,
      requestNote,
      goNext,
      goPrev,
      toggleSilence,
      hasNext: Boolean(nextVideo),
      hasPrev: Boolean(prevVideo),
      shortcutsOpen: false,
      hasLoop: false,
    });

    actionsRef.current = {
      togglePlay,
      seekBy,
      seekTo: (seconds) => seekTo(seconds),
      adjustVolume,
      toggleMute,
      toggleFullscreen,
      toggleTheater: () => {
        onToggleTheaterRef.current();
        showRipple('theater');
        showControls();
      },
      togglePip,
      changeSpeed,
      setPlaybackSpeed,
      jumpPercent,
      setLoopA,
      setLoopB,
      clearLoop,
      toggleShortcuts,
      closeShortcuts,
      requestNote,
      goNext,
      goPrev,
      toggleSilence,
      hasNext: Boolean(nextVideo),
      hasPrev: Boolean(prevVideo),
      shortcutsOpen,
      hasLoop: loopA !== null,
    };

    // Global YouTube-style keyboard shortcuts (ignored while typing in fields).
    useEffect(() => {
      const handleKeyDown = (event: KeyboardEvent) => {
        const target = event.target as HTMLElement | null;
        if (target) {
          const tag = target.tagName;
          if (
            tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            target.isContentEditable
          ) {
            return;
          }
        }
        if (event.ctrlKey || event.metaKey || event.altKey) {
          return;
        }

        const actions = actionsRef.current;
        const key = event.key;
        const lower = key.toLowerCase();
        const isShift = event.shiftKey;
        const prevent = () => event.preventDefault();

        if (key === '?' || (key === '/' && isShift)) {
          prevent();
          if (!event.repeat) {
            actions.toggleShortcuts();
          }
          return;
        }

        if (actions.shortcutsOpen) {
          if (key === 'Escape') {
            prevent();
            actions.closeShortcuts();
          }
          return;
        }

        if (key === ' ' || lower === 'k') {
          prevent();
          if (!event.repeat) actions.togglePlay();
          return;
        }
        if (lower === 'j') {
          prevent();
          actions.seekBy(-10);
          return;
        }
        if (lower === 'l') {
          prevent();
          actions.seekBy(10);
          return;
        }
        if (key === 'ArrowLeft') {
          prevent();
          actions.seekBy(-5);
          return;
        }
        if (key === 'ArrowRight') {
          prevent();
          actions.seekBy(5);
          return;
        }
        if (key === 'ArrowUp') {
          prevent();
          actions.adjustVolume(0.05);
          return;
        }
        if (key === 'ArrowDown') {
          prevent();
          actions.adjustVolume(-0.05);
          return;
        }
        if (lower === 'm') {
          prevent();
          if (!event.repeat) actions.toggleMute();
          return;
        }
        if (lower === 'f') {
          prevent();
          if (!event.repeat) actions.toggleFullscreen();
          return;
        }
        if (lower === 't') {
          prevent();
          if (!event.repeat) actions.toggleTheater();
          return;
        }
        if (lower === 'p') {
          prevent();
          if (isShift) {
            if (!event.repeat && actions.hasPrev) actions.goPrev();
          } else if (!event.repeat) {
            actions.togglePip();
          }
          return;
        }
        if (lower === 'n') {
          prevent();
          if (isShift) {
            if (!event.repeat && actions.hasNext) actions.goNext();
          } else if (!event.repeat) {
            actions.requestNote();
          }
          return;
        }
        if (key === ']') {
          prevent();
          actions.changeSpeed(0.1);
          return;
        }
        if (key === '[') {
          prevent();
          actions.changeSpeed(-0.1);
          return;
        }
        if ((key === '.' || key === '>') && isShift) {
          prevent();
          actions.changeSpeed(0.25);
          return;
        }
        if ((key === ',' || key === '<') && isShift) {
          prevent();
          actions.changeSpeed(-0.25);
          return;
        }
        if (key >= '0' && key <= '9') {
          prevent();
          actions.jumpPercent(Number(key) * 10);
          return;
        }
        if (lower === 'a') {
          prevent();
          if (!event.repeat) actions.setLoopA();
          return;
        }
        if (lower === 'b') {
          prevent();
          if (!event.repeat) actions.setLoopB();
          return;
        }
        if (lower === 'd') {
          prevent();
          if (!event.repeat) actions.toggleSilence();
          return;
        }
        if (key === 'Escape') {
          if (actions.hasLoop) {
            prevent();
            actions.clearLoop();
          }
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const handleLoadedMetadata = () => {
      const el = videoRef.current;
      if (!el) return;
      const rawDuration = el.duration;
      if (Number.isFinite(rawDuration) && rawDuration > 0) {
        setMetaDuration(rawDuration);
        if (
          video.sourceType === 'GDRIVE' &&
          video.durationSec <= 0 &&
          rawDuration > 0 &&
          !durationBackfillRequestedRef.current
        ) {
          durationBackfillRequestedRef.current = true;
          void api
            .patch(`/api/videos/${encodeURIComponent(video.id)}/duration`, {
              durationSec: rawDuration,
            })
            .then(() => {
              void queryClient.invalidateQueries({ queryKey: ['video', video.id] });
              void queryClient.invalidateQueries({ queryKey: ['playlist'] });
              void queryClient.invalidateQueries({ queryKey: ['playlists'] });
              void queryClient.invalidateQueries({ queryKey: ['home'] });
            })
            .catch(() => undefined);
        }
      }

      try {
        el.playbackRate = usePlayerStore.getState().playbackRate;
        el.preservesPitch = true;
        (
          el as HTMLVideoElement & { webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean }
        ).webkitPreservesPitch = true;
      } catch {
        // Ignore.
      }

      let timestamp = streamOffsetRef.current;
      if (directRef.current) {
        const pending = pendingSeekRef.current;
        if (pending !== null) {
          const limit =
            Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : pending;
          const clamped = Math.min(Math.max(0, pending), limit);
          try {
            el.currentTime = clamped;
          } catch {
            // Ignore transient seek error.
          }
          pendingSeekRef.current = null;
          timestamp = clamped;
        } else {
          timestamp = el.currentTime;
        }
      } else {
        timestamp = streamOffsetRef.current + el.currentTime;
      }

      setVirtualTime(timestamp);
      lastKnownTimeRef.current = timestamp;
      hasLoadedRef.current = true;
      updateBufferedState();

      if (!initialLoadHandledRef.current) {
        initialLoadHandledRef.current = true;
        if (timestamp > 1) {
          setResumeToast(timestamp);
        }
      }

      if (shouldPlayAfterLoadRef.current) {
        shouldPlayAfterLoadRef.current = false;
        void el.play().catch(() => undefined);
      }
    };

    const handleTimeUpdate = () => {
      const el = videoRef.current;
      if (!el) return;
      const current = computeVirtualTime();
      lastKnownTimeRef.current = current;
      setVirtualTime(current);
      updateBufferedState();

      const a = loopARef.current;
      const b = loopBRef.current;
      if (a !== null && b !== null && current >= b - 0.03) {
        seekTo(a);
      }
    };

    const handleSeeked = () => {
      const el = videoRef.current;
      if (!el || !hasLoadedRef.current) {
        return;
      }
      const current = computeVirtualTime();
      lastKnownTimeRef.current = current;
      setVirtualTime(current);
      const delta = consumeWatchedDelta(progressAnchorRef.current !== null);
      sendProgress(current, delta, { invalidate: true });
    };

    const handlePlay = () => {
      setIsPlaying(true);
      isPlayingRef.current = true;
      progressAnchorRef.current = Date.now();
      setIsEnded(false);
      setEndedOverlay(null);
      showControls();
    };

    const handlePause = () => {
      const wasPlaying = isPlayingRef.current;
      const delta = consumeWatchedDelta(false);
      setIsPlaying(false);
      isPlayingRef.current = false;
      clearHideTimer();
      setControlsVisible(true);
      if (wasPlaying && hasLoadedRef.current) {
        const current = computeVirtualTime();
        lastKnownTimeRef.current = current;
        sendProgress(current, delta, { invalidate: true });
      }
    };

    const handleEnded = () => {
      const delta = consumeWatchedDelta(false);
      const current = computeVirtualTime();
      const finalPosition =
        durationRef.current > 0 ? durationRef.current : Math.max(0, current);
      lastKnownTimeRef.current = finalPosition;
      setIsPlaying(false);
      isPlayingRef.current = false;
      setIsEnded(true);
      clearHideTimer();
      setControlsVisible(true);
      sendProgress(finalPosition, delta, { invalidate: true });
      if (autoplayNextRef.current && nextVideoRef.current) {
        setEndedOverlay({ remaining: 5 });
      }
    };

    const handleVideoError = () => {
      const el = videoRef.current;
      if (!el || unmountedRef.current) return;
      const code = el.error?.code;
      if (code === 1) {
        return;
      }
      if (!el.currentSrc && !el.getAttribute('src')) {
        return;
      }

      if (video.sourceType === 'GDRIVE') {
        const checkOffline = async () => {
          let offline = typeof navigator !== 'undefined' && navigator.onLine === false;
          let authRequired = false;
          if (!offline) {
            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), 8000);
            try {
              const response = await fetch(
                `/api/stream/video/${encodeURIComponent(video.id)}`,
                { headers: { Range: 'bytes=0-0' }, signal: controller.signal },
              );
              if (response.status === 401) {
                authRequired = true;
              } else if (
                response.status === 502 ||
                response.status === 503 ||
                response.status === 504
              ) {
                offline = true;
              }
              void response.body?.cancel().catch(() => undefined);
            } catch {
              offline = true;
            } finally {
              window.clearTimeout(timeoutId);
            }
          }
          if (unmountedRef.current) return;
          if (authRequired) {
            setIsPlaying(false);
            isPlayingRef.current = false;
            setLoadError(null);
            setDriveOffline(false);
            setDriveAuthError(true);
          } else if (offline) {
            setIsPlaying(false);
            isPlayingRef.current = false;
            setLoadError(null);
            setDriveAuthError(false);
            setDriveOffline(true);
          } else {
            setDriveAuthError(false);
            setLoadError(
              code === 4
                ? 'This video format could not be played in the browser.'
                : 'The video stream could not be loaded.',
            );
          }
        };
        void checkOffline();
        return;
      }

      setLoadError(
        code === 4
          ? 'This video format could not be played in the browser.'
          : 'The video stream could not be loaded.',
      );
    };

    const handleVideoClick = () => {
      if (Date.now() - lastTouchAtRef.current < 600) {
        return;
      }
      togglePlay();
    };

    const handleSurfacePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'touch') {
        return;
      }
      const target = event.target as HTMLElement;
      if (target.closest('[data-player-control]') || target.closest('[data-surface-ignore]')) {
        return;
      }
      lastTouchAtRef.current = Date.now();
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const now = performance.now();
      const last = lastTapRef.current;

      if (last && now - last.time < 320 && Math.abs(x - last.x) < 70) {
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        lastTapRef.current = null;
        if (x < rect.width / 3) {
          seekBy(-10);
        } else if (x > (rect.width * 2) / 3) {
          seekBy(10);
        } else {
          togglePlay();
        }
        return;
      }

      lastTapRef.current = { time: now, x };
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      singleTapTimerRef.current = window.setTimeout(() => {
        singleTapTimerRef.current = null;
        lastTapRef.current = null;
        setControlsVisible((visible) => !visible);
      }, 280);
    };

    const timeFromClientX = (clientX: number): number => {
      const timeline = timelineRef.current;
      const duration = durationRef.current;
      if (!timeline || duration <= 0) return 0;
      const rect = timeline.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      const ratio = clamp01((clientX - rect.left) / rect.width);
      return ratio * duration;
    };

    const handleTimelinePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      if ((event.target as HTMLElement).closest('[data-note-tick]')) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      draggingRef.current = true;
      setDragTime(timeFromClientX(event.clientX));
      showControls();
    };

    const handleTimelinePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      setDragTime(timeFromClientX(event.clientX));
    };

    const handleTimelinePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      const nextTime = timeFromClientX(event.clientX);
      setDragTime(null);
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer capture may already be released.
      }
      seekTo(nextTime);
    };

    const handleTimelinePointerCancel = () => {
      draggingRef.current = false;
      setDragTime(null);
    };

    const displayedTime = dragTime ?? virtualTime;
    const duration = effectiveDuration;
    const playedPercent = duration > 0 ? clamp01(displayedTime / duration) * 100 : 0;
    const bufferedPercent = duration > 0 ? clamp01(bufferedEnd / duration) * 100 : 0;
    const remainingToNext = endedOverlay?.remaining ?? 0;
    const countdownRatio = clamp01(remainingToNext / 5);
    const countdownCircumference = 2 * Math.PI * 16;

    return (
      <div
        ref={containerRef}
        className={`player-container relative isolate w-full select-none overflow-hidden rounded-xl border border-border-subtle bg-black ${
          theaterMode ? 'h-[min(78vh,56.25vw)] max-h-[78vh]' : 'aspect-video'
        } ${!controlsVisible && isPlaying ? 'cursor-none' : ''}`}
        onMouseMove={showControls}
        onMouseLeave={() => {
          if (isPlayingRef.current) scheduleHide();
        }}
        onPointerUp={handleSurfacePointerUp}
      >
        <video
          ref={videoRef}
          playsInline
          preload="metadata"
          className="h-full w-full bg-black object-contain"
          onClick={handleVideoClick}
          onLoadedMetadata={handleLoadedMetadata}
          onDurationChange={() => {
            const el = videoRef.current;
            if (el && Number.isFinite(el.duration) && el.duration > 0) {
              setMetaDuration(el.duration);
            }
          }}
          onTimeUpdate={handleTimeUpdate}
          onSeeked={handleSeeked}
          onProgress={updateBufferedState}
          onPlay={handlePlay}
          onPause={handlePause}
          onEnded={handleEnded}
          onError={handleVideoError}
          onVolumeChange={() => {
            const el = videoRef.current;
            if (!el) return;
            setVolume(el.volume);
            setMuted(el.muted);
          }}
        />

        {/* Center play / replay shortcut */}
        {!isPlaying && !loadError && !endedOverlay && (
          <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center">
            <button
              type="button"
              data-surface-ignore
              aria-label={isEnded ? 'Replay video' : 'Play video'}
              onClick={(event) => {
                event.stopPropagation();
                if (isEnded) {
                  seekTo(0, { play: true });
                } else {
                  play();
                }
              }}
              className="pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white shadow-2xl transition-transform hover:scale-105 hover:bg-black/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              {isEnded ? (
                <RotateCcw className="h-7 w-7" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 h-7 w-7" fill="currentColor" aria-hidden="true" />
              )}
            </button>
          </div>
        )}

        {/* Center ripple feedback */}
        {ripple && (
          <div
            key={ripple.id}
            className="player-ripple pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
          >
            <div className="flex min-w-[64px] flex-col items-center justify-center gap-1 rounded-2xl bg-black/65 px-4 py-3 text-white shadow-2xl">
              <RippleContent ripple={ripple} />
            </div>
          </div>
        )}

        {/* Resume toast */}
        {resumeToast !== null && (
          <div
            className="absolute left-3 top-3 z-30 flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-elevated/95 px-3 py-2 text-xs text-text-primary shadow-xl"
            data-player-control
          >
            <span>
              Resumed from{' '}
              <span className="font-mono tabular-nums">{formatTime(resumeToast)}</span> —
            </span>
            <button
              type="button"
              onClick={() => {
                setResumeToast(null);
                seekTo(0);
              }}
              className="font-medium text-accent-primary transition-colors hover:text-accent-hover"
            >
              Start Over
            </button>
          </div>
        )}

        {/* A-B loop badge */}
        {loopA !== null && (
          <div
            className="absolute right-3 top-3 z-30 flex items-center gap-2 rounded-full border border-accent-primary/40 bg-black/75 px-2.5 py-1 text-[11px] text-text-primary"
            data-player-control
          >
            <span className="font-mono tabular-nums">
              A {formatTime(loopA)}
              {loopB !== null ? ` → B ${formatTime(loopB)}` : ' → set B'}
            </span>
            <button
              type="button"
              onClick={clearLoop}
              aria-label="Clear A-B loop"
              title="Clear loop (Esc)"
              className="text-text-secondary hover:text-text-primary"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Auto-next overlay */}
        {endedOverlay && nextVideo && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            data-player-control
          >
            <div className="flex w-full max-w-md items-center gap-4 rounded-xl border border-border-subtle bg-bg-elevated p-4 shadow-2xl">
              <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-bg-surface">
                <img
                  src={`/api/stream/thumb/${nextVideo.id}`}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/45">
                  <span className="relative flex h-11 w-11 items-center justify-center">
                    <svg viewBox="0 0 36 36" className="h-11 w-11 -rotate-90">
                      <circle
                        cx="18"
                        cy="18"
                        r="16"
                        fill="none"
                        stroke="rgba(255,255,255,0.18)"
                        strokeWidth="2.5"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="16"
                        fill="none"
                        stroke="#3B82F6"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeDasharray={countdownCircumference}
                        strokeDashoffset={countdownCircumference * (1 - countdownRatio)}
                      />
                    </svg>
                    <span className="absolute font-mono text-sm font-semibold tabular-nums text-white">
                      {remainingToNext}
                    </span>
                  </span>
                </span>
              </div>
              <div className="min-w-0 flex-1">
                {nextVideo.topicTitle ? (
                  <>
                    <p className="text-[11px] font-medium leading-snug text-accent-primary line-clamp-2">
                      Up Next • {nextVideo.topicTitle} — {nextVideo.title}
                    </p>
                    <p className="mt-1 text-[10px] font-medium text-text-muted">
                      Auto-playing in {remainingToNext}s
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-[11px] font-medium text-text-muted">
                      Up next in {remainingToNext}s
                    </p>
                    <p className="mt-1 text-sm font-semibold leading-snug text-text-primary line-clamp-2">
                      {nextVideo.title}
                    </p>
                  </>
                )}
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEndedOverlay(null);
                      onNextRef.current(true);
                    }}
                    className="rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
                  >
                    Play Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setEndedOverlay(null)}
                    className="rounded-lg border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {driveAuthError && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-black/92 p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-status-warning" aria-hidden="true" />
            <p className="max-w-md text-sm font-medium text-text-primary">
              Google Drive authentication failed — Reconnect your Google Drive account
            </p>
            <p className="max-w-sm text-xs text-text-secondary">
              Open Settings to reconnect Google Drive, then retry this lecture.
            </p>
            <div className="flex items-center gap-2">
              <a
                href="/settings"
                className="rounded-lg bg-accent-primary px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
              >
                Open Settings
              </a>
              <button
                type="button"
                onClick={handleRetryStream}
                className="rounded-lg border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {driveOffline && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-black/92 p-6 text-center">
            <WifiOff className="h-8 w-8 text-status-warning" aria-hidden="true" />
            <p className="max-w-md text-sm font-medium text-text-primary">
              Offline — Connect to the internet to stream this Google Drive lecture
            </p>
            <button
              type="button"
              onClick={handleRetryStream}
              className="rounded-lg bg-accent-primary px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover"
            >
              Retry
            </button>
          </div>
        )}

        {loadError && !driveOffline && !driveAuthError && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-black/92 p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-status-warning" aria-hidden="true" />
            <p className="text-sm font-medium text-text-primary">Unable to play this lecture</p>
            <p className="max-w-sm text-xs text-text-secondary">{loadError}</p>
            <button
              type="button"
              onClick={handleRetryStream}
              className="mt-1 rounded-lg border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
            >
              Retry
            </button>
          </div>
        )}

        {/* Controls bar */}
        <div
          data-player-control
          className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-3 pb-2.5 pt-10 transition-opacity duration-200 ${
            controlsVisible
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
        >
          {/* Timeline scrubber */}
          <div
            ref={timelineRef}
            role="slider"
            aria-label="Video timeline"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(displayedTime)}
            tabIndex={-1}
            onPointerDown={handleTimelinePointerDown}
            onPointerMove={handleTimelinePointerMove}
            onPointerUp={handleTimelinePointerUp}
            onPointerCancel={handleTimelinePointerCancel}
            className="relative mb-2 flex h-4 cursor-pointer touch-none items-center"
          >
            <div className="relative h-1.5 w-full rounded-full bg-white/20">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-white/30"
                style={{ width: `${bufferedPercent}%` }}
              />
              <ABLoopBar duration={duration} pointA={loopA} pointB={loopB} />
              <div
                className="absolute inset-y-0 left-0 z-[2] rounded-full bg-status-danger"
                style={{ width: `${playedPercent}%` }}
              />
              {duration > 0 &&
                notes.map((note) => {
                  const left = clamp01(note.timestampSec / duration) * 100;
                  const color = NOTE_TAG_COLORS[note.tag] ?? 'var(--accent-primary)';
                  return (
                    <button
                      key={note.id}
                      type="button"
                      data-note-tick
                      title={`${formatTime(note.timestampSec)} — ${note.title}`}
                      aria-label={`Jump to note at ${formatTime(note.timestampSec)}: ${note.title}`}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        seekTo(note.timestampSec);
                      }}
                      className="absolute top-1/2 z-[5] h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-black/50 transition-transform hover:scale-y-125 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      style={{ left: `${left}%`, backgroundColor: color }}
                    />
                  );
                })}
              <div
                className="absolute top-1/2 z-[4] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-status-danger shadow"
                style={{ left: `${playedPercent}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-white">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              title={isPlaying ? 'Pause (K)' : 'Play (K)'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5" fill="currentColor" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={goPrev}
              disabled={!prevVideo}
              aria-label="Previous lecture"
              title="Previous lecture (Shift+P)"
              className="hidden h-8 w-8 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={!nextVideo}
              aria-label="Next lecture"
              title="Next lecture (Shift+N)"
              className="hidden h-8 w-8 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35 sm:flex"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                title={muted ? 'Unmute (M)' : 'Mute (M)'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : volume < 0.5 ? (
                  <Volume1 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(event) => {
                  const el = videoRef.current;
                  const next = Number(event.target.value);
                  if (el) {
                    el.volume = next;
                    if (next > 0 && el.muted) el.muted = false;
                    setMuted(false);
                  }
                  setVolume(next);
                  showControls();
                }}
                aria-label="Volume"
                className="hidden w-16 accent-white sm:block"
              />
            </div>

            <span className="ml-1 shrink-0 font-mono text-[11px] tabular-nums text-white/90 sm:text-xs">
              {formatTime(displayedTime)} / {formatTime(duration)}
            </span>

            {loopA !== null && (
              <span className="ml-1 hidden items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[10px] tabular-nums text-white/80 md:inline-flex">
                A-B
              </span>
            )}

            <div className="ml-auto flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  requestNote();
                }}
                title="Add timestamped note (N)"
                aria-label="Add timestamped note"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15"
              >
                <StickyNote className="h-4 w-4" aria-hidden="true" />
              </button>

              <SpeedMenu
                speed={speed}
                onChange={setPlaybackSpeed}
                onOpenChange={handleSpeedMenuOpenChange}
              />

              <DynamicSpeedPopover
                settings={silenceSettings}
                baseSpeed={speed}
                isSkipping={silenceSkipping}
                sessionSavedSec={sessionSavedSec}
                getLiveDb={getLiveDb}
                onChange={onSilenceChange}
                onOpenChange={handleDynamicPopoverOpenChange}
              />

              <button
                type="button"
                onClick={togglePip}
                title="Picture-in-Picture (P)"
                aria-label="Picture-in-Picture"
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-white/15 ${
                  pipActive ? 'text-accent-primary' : 'text-white/90'
                }`}
              >
                <PictureInPicture2 className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleTheaterRef.current();
                  showControls();
                }}
                title="Theater mode (T)"
                aria-label="Toggle theater mode"
                className={`hidden h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-white/15 sm:flex ${
                  theaterMode ? 'text-accent-primary' : 'text-white/90'
                }`}
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-sm border border-current">
                  <span className="h-1.5 w-2.5 border-t border-current" />
                </span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                title="Fullscreen (F)"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15"
              >
                {isFullscreen ? (
                  <Minimize className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Maximize className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleShortcuts}
                title="Keyboard shortcuts (?)"
                aria-label="Keyboard shortcuts"
                className="hidden h-8 w-8 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 sm:flex"
              >
                <Keyboard className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <ShortcutsModal open={shortcutsOpen} onClose={closeShortcuts} />
      </div>
    );
  },
);
