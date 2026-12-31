import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Cloud,
  ExternalLink,
  FileText,
  Gauge,
  ListPlus,
  Loader2,
  MonitorPlay,
  PanelRight,
  Plus,
  StickyNote,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { api, getStoredProfileId } from '../api/client';
import {
  useCustomPlaylists,
  useDeleteNote,
  useOptimizeVideo,
  usePlaylist,
  useProfiles,
  useToggleComplete,
  useUpdatePlaylist,
  useUpdateProfile,
  useVideo,
} from '../api/hooks';
import type { ProfileAppState, StudyDocumentDto } from '../api/types';
import { CourseTopicSwitcher } from '../components/course/CourseTopicSwitcher';
import { QuickNotePopover } from '../components/notes/QuickNotePopover';
import { AddToCustomPlaylistModal } from '../components/playlist/AddToCustomPlaylistModal';
import {
  CustomVideoPlayer,
  type CustomVideoPlayerHandle,
} from '../components/player/CustomVideoPlayer';
import type {
  SilenceSettingsPatch,
  SilenceSettingsView,
} from '../components/player/DynamicSpeedPopover';
import { PlaylistQueuePanel } from '../components/playlist/PlaylistQueuePanel';
import { usePlayerStore } from '../store/playerStore';
import { formatBytes, formatSpeed, formatTime } from '../utils/format';
import { noteTagMeta } from '../utils/noteTags';

type WatchTab = 'notes' | 'pdfs' | 'overview';

function DocumentPreview({
  doc,
  className,
}: {
  doc: StudyDocumentDto;
  className?: string;
}) {
  const src = `/api/stream/doc/${encodeURIComponent(doc.id)}`;
  if (doc.fileType === 'image') {
    return (
      <img
        src={src}
        alt={doc.title}
        className={`h-full w-full bg-bg-base object-contain ${className ?? ''}`}
      />
    );
  }
  return (
    <iframe
      key={doc.id}
      src={src}
      title={doc.title}
      className={`h-full w-full border-0 bg-bg-base ${className ?? ''}`}
    />
  );
}

export function WatchPage() {
  const { videoId } = useParams<{ videoId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  const videoQuery = useVideo(videoId);
  const video = videoQuery.data;
  const playlistQuery = usePlaylist(video?.playlistId);
  const playlist = playlistQuery.data;
  const customPlaylistId = searchParams.get('customPlaylist');
  const customPlaylistsQuery = useCustomPlaylists();
  const activeCustomPlaylist = useMemo(() => {
    if (!customPlaylistId || !video) {
      return null;
    }
    const found = (customPlaylistsQuery.data ?? []).find(
      (item) => item.id === customPlaylistId,
    );
    if (!found || !found.items.some((item) => item.videoId === video.id)) {
      return null;
    }
    return found;
  }, [customPlaylistId, customPlaylistsQuery.data, video]);
  const customQueueItems = useMemo(
    () =>
      activeCustomPlaylist
        ? activeCustomPlaylist.items.filter((item) => !item.video.isMissing)
        : [],
    [activeCustomPlaylist],
  );

  const updatePlaylist = useUpdatePlaylist();
  const updateProfile = useUpdateProfile();
  const profilesQuery = useProfiles();
  const optimize = useOptimizeVideo();
  const toggleComplete = useToggleComplete();
  const deleteNote = useDeleteNote();

  const playerRef = useRef<CustomVideoPlayerHandle>(null);
  const speedSaveTimerRef = useRef<number | null>(null);
  const pendingSpeedRef = useRef<number | null>(null);
  const activePlaylistIdRef = useRef<string | null>(null);
  const lastPlaylistIdRef = useRef<string | null>(null);

  const theaterMode = usePlayerStore((state) => state.theaterMode);
  const toggleTheaterMode = usePlayerStore((state) => state.toggleTheaterMode);
  const activeSpeed = usePlayerStore((state) => state.playbackRate);

  const [activeTab, setActiveTab] = useState<WatchTab>('notes');
  const [pdfSplitOpen, setPdfSplitOpen] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [quickNoteTime, setQuickNoteTime] = useState<number | null>(null);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);
  const [addToPlaylistOpen, setAddToPlaylistOpen] = useState(false);
  const [silenceSettings, setSilenceSettings] = useState<SilenceSettingsView>({
    enabled: false,
    skipSpeed: 3.5,
    thresholdDb: -35,
    minSilenceMs: 450,
    globalThresholdDb: -35,
    playlistThresholdDb: null,
  });

  const silenceSettingsRef = useRef(silenceSettings);
  silenceSettingsRef.current = silenceSettings;
  const silenceLoadedKeyRef = useRef<string | null>(null);
  const profileSilenceTimerRef = useRef<number | null>(null);
  const pendingProfileSilenceRef = useRef<Partial<ProfileAppState>>({});
  const playlistSilenceTimerRef = useRef<number | null>(null);
  const pendingPlaylistSilenceRef = useRef<number | null | undefined>(undefined);
  const updateProfileRef = useRef(updateProfile);
  updateProfileRef.current = updateProfile;
  const updatePlaylistRef = useRef(updatePlaylist);
  updatePlaylistRef.current = updatePlaylist;
  const activeProfileIdRef = useRef<string | null>(null);

  activePlaylistIdRef.current = playlist?.id ?? video?.playlistId ?? null;

  const activeProfile = useMemo(() => {
    const list = profilesQuery.data ?? [];
    const storedProfileId = getStoredProfileId();
    if (storedProfileId) {
      const match = list.find((profile) => profile.id === storedProfileId);
      if (match) {
        return match;
      }
    }
    return list[0] ?? null;
  }, [profilesQuery.data]);
  activeProfileIdRef.current = activeProfile?.id ?? null;

  // Load silence settings once per profile + playlist pair.
  useEffect(() => {
    if (!activeProfile || !playlist) {
      return;
    }
    const key = `${activeProfile.id}:${playlist.id}`;
    if (silenceLoadedKeyRef.current === key) {
      return;
    }
    silenceLoadedKeyRef.current = key;
    const appState = activeProfile.appState;
    const globalThreshold = appState?.skipSilenceThresholdDb ?? -35;
    const playlistThreshold = playlist.silenceThresholdDb ?? null;
    setSilenceSettings({
      enabled: appState?.skipSilenceEnabled ?? false,
      skipSpeed: appState?.skipSilenceSpeed ?? 3.5,
      thresholdDb: playlistThreshold ?? globalThreshold,
      minSilenceMs: appState?.skipSilenceMinMs ?? 450,
      globalThresholdDb: globalThreshold,
      playlistThresholdDb: playlistThreshold,
    });
  }, [activeProfile, playlist]);

  const flushProfileSilence = useCallback(() => {
    const patch = pendingProfileSilenceRef.current;
    pendingProfileSilenceRef.current = {};
    const profileId = activeProfileIdRef.current;
    if (profileId && Object.keys(patch).length > 0) {
      updateProfileRef.current.mutate({ id: profileId, payload: { appState: patch } });
    }
  }, []);

  const flushPlaylistSilence = useCallback(() => {
    const value = pendingPlaylistSilenceRef.current;
    pendingPlaylistSilenceRef.current = undefined;
    const playlistId = activePlaylistIdRef.current;
    if (playlistId && value !== undefined) {
      updatePlaylistRef.current.mutate({
        id: playlistId,
        payload: { silenceThresholdDb: value },
      });
    }
  }, []);

  const scheduleProfileSilencePatch = useCallback(
    (patch: Partial<ProfileAppState>) => {
      pendingProfileSilenceRef.current = {
        ...pendingProfileSilenceRef.current,
        ...patch,
      };
      if (profileSilenceTimerRef.current !== null) {
        window.clearTimeout(profileSilenceTimerRef.current);
      }
      profileSilenceTimerRef.current = window.setTimeout(() => {
        profileSilenceTimerRef.current = null;
        flushProfileSilence();
      }, 250);
    },
    [flushProfileSilence],
  );

  const schedulePlaylistSilencePatch = useCallback(
    (value: number | null) => {
      pendingPlaylistSilenceRef.current = value;
      if (playlistSilenceTimerRef.current !== null) {
        window.clearTimeout(playlistSilenceTimerRef.current);
      }
      playlistSilenceTimerRef.current = window.setTimeout(() => {
        playlistSilenceTimerRef.current = null;
        flushPlaylistSilence();
      }, 250);
    },
    [flushPlaylistSilence],
  );

  const handleSilenceChange = useCallback(
    (patch: SilenceSettingsPatch) => {
      const prev = silenceSettingsRef.current;
      const next: SilenceSettingsView = { ...prev };
      const profilePatch: Partial<ProfileAppState> = {};
      let playlistPatch: number | null | undefined;

      if (patch.enabled !== undefined) {
        next.enabled = patch.enabled;
        profilePatch.skipSilenceEnabled = patch.enabled;
      }
      if (patch.skipSpeed !== undefined) {
        const value = Math.min(4, Math.max(1.5, Math.round(patch.skipSpeed * 100) / 100));
        next.skipSpeed = value;
        profilePatch.skipSilenceSpeed = value;
      }
      if (patch.minSilenceMs !== undefined) {
        const value = Math.min(1500, Math.max(200, Math.round(patch.minSilenceMs)));
        next.minSilenceMs = value;
        profilePatch.skipSilenceMinMs = value;
      }
      if (patch.playlistOverride === true) {
        next.playlistThresholdDb = prev.thresholdDb;
        playlistPatch = prev.thresholdDb;
      } else if (patch.playlistOverride === false) {
        next.playlistThresholdDb = null;
        next.thresholdDb = prev.globalThresholdDb;
        playlistPatch = null;
      }
      if (patch.thresholdDb !== undefined) {
        const value = Math.min(-15, Math.max(-55, Math.round(patch.thresholdDb)));
        next.thresholdDb = value;
        if (prev.playlistThresholdDb !== null) {
          next.playlistThresholdDb = value;
          playlistPatch = value;
        } else {
          next.globalThresholdDb = value;
          profilePatch.skipSilenceThresholdDb = value;
        }
      }

      silenceSettingsRef.current = next;
      setSilenceSettings(next);
      if (Object.keys(profilePatch).length > 0) {
        scheduleProfileSilencePatch(profilePatch);
      }
      if (playlistPatch !== undefined) {
        schedulePlaylistSilencePatch(playlistPatch);
      }
    },
    [schedulePlaylistSilencePatch, scheduleProfileSilencePatch],
  );

  useEffect(() => {
    return () => {
      if (profileSilenceTimerRef.current !== null) {
        window.clearTimeout(profileSilenceTimerRef.current);
        profileSilenceTimerRef.current = null;
        flushProfileSilence();
      }
      if (playlistSilenceTimerRef.current !== null) {
        window.clearTimeout(playlistSilenceTimerRef.current);
        playlistSilenceTimerRef.current = null;
        flushPlaylistSilence();
      }
    };
  }, [flushPlaylistSilence, flushProfileSilence]);

  const autoPlay = Boolean(
    (location.state as { autoplay?: boolean } | null)?.autoplay,
  );

  useEffect(() => {
    setQuickNoteTime(null);
    setOptimizeError(null);
    setAddToPlaylistOpen(false);
    setActiveTab('notes');
  }, [videoId]);

  useEffect(() => {
    if (videoId) {
      setPdfSplitOpen(false);
      setSelectedDocId(null);
    }
  }, [videoId]);

  // Initialize store with playlist speed memory once per playlist.
  useLayoutEffect(() => {
    if (!video || !playlist) {
      return;
    }
    const store = usePlayerStore.getState();
    store.setActiveMedia(video.id, playlist.id);
    if (lastPlaylistIdRef.current !== playlist.id) {
      lastPlaylistIdRef.current = playlist.id;
      store.setPlaybackRate(playlist.preferredSpeed > 0 ? playlist.preferredSpeed : 1);
    }
  }, [video?.id, playlist?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Flush pending speed memory when leaving the page.
  useEffect(() => {
    return () => {
      if (speedSaveTimerRef.current !== null) {
        window.clearTimeout(speedSaveTimerRef.current);
        speedSaveTimerRef.current = null;
        const pending = pendingSpeedRef.current;
        pendingSpeedRef.current = null;
        const playlistId = activePlaylistIdRef.current;
        if (pending !== null && playlistId) {
          void api
            .patch(`/api/playlists/${encodeURIComponent(playlistId)}`, {
              preferredSpeed: pending,
            })
            .catch(() => undefined);
        }
      }
    };
  }, []);

  const handleSpeedChange = useCallback(
    (speed: number) => {
      const playlistId = activePlaylistIdRef.current;
      if (!playlistId) {
        return;
      }
      pendingSpeedRef.current = speed;
      if (speedSaveTimerRef.current !== null) {
        window.clearTimeout(speedSaveTimerRef.current);
      }
      speedSaveTimerRef.current = window.setTimeout(() => {
        speedSaveTimerRef.current = null;
        const pending = pendingSpeedRef.current;
        pendingSpeedRef.current = null;
        if (pending !== null) {
          updatePlaylist.mutate({
            id: playlistId,
            payload: { preferredSpeed: pending },
          });
        }
      }, 300);
    },
    [updatePlaylist],
  );

  const initialPositionSec = useMemo(() => {
    if (!video) {
      return 0;
    }
    const timestampParam = searchParams.get('t');
    if (timestampParam !== null) {
      const parsed = Number(timestampParam);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return parsed;
      }
    }
    const progress = video.progress;
    if (!progress) {
      return 0;
    }
    if (
      progress.isCompleted &&
      video.durationSec > 0 &&
      video.durationSec - progress.lastPositionSec <= 10
    ) {
      return 0;
    }
    return Math.max(0, progress.lastPositionSec);
  }, [searchParams, video]);

  const nextVideo = useMemo(() => {
    if (!video) {
      return null;
    }
    if (activeCustomPlaylist) {
      const index = customQueueItems.findIndex((item) => item.videoId === video.id);
      const nextItem = index >= 0 ? customQueueItems[index + 1] : undefined;
      if (!nextItem) {
        return null;
      }
      return {
        id: nextItem.videoId,
        title: nextItem.video.title,
        topicTitle: undefined,
      };
    }
    const targetId = video.nextCourseVideoId ?? video.nextVideoId ?? null;
    if (!targetId) {
      return null;
    }
    const courseNeighbor =
      video.nextCourseVideo && video.nextCourseVideo.id === targetId
        ? video.nextCourseVideo
        : null;
    const next = playlist?.videos.find((item) => item.id === targetId);
    const currentTopic = video.courseTopics.find((topic) => topic.id === video.playlistId);
    const crossTopic = Boolean(
      courseNeighbor &&
        courseNeighbor.topicTitle &&
        courseNeighbor.topicTitle !== currentTopic?.title &&
        courseNeighbor.id !== video.nextVideoId,
    );
    return {
      id: targetId,
      title: courseNeighbor?.title ?? next?.title ?? 'Next lecture',
      topicTitle: crossTopic ? (courseNeighbor?.topicTitle ?? undefined) : undefined,
    };
  }, [activeCustomPlaylist, customQueueItems, playlist?.videos, video]);

  const prevVideo = useMemo(() => {
    if (!video) {
      return null;
    }
    if (activeCustomPlaylist) {
      const index = customQueueItems.findIndex((item) => item.videoId === video.id);
      const prevItem = index > 0 ? customQueueItems[index - 1] : undefined;
      if (!prevItem) {
        return null;
      }
      return {
        id: prevItem.videoId,
        title: prevItem.video.title,
        topicTitle: undefined,
      };
    }
    const targetId = video.prevCourseVideoId ?? video.prevVideoId ?? null;
    if (!targetId) {
      return null;
    }
    const courseNeighbor =
      video.prevCourseVideo && video.prevCourseVideo.id === targetId
        ? video.prevCourseVideo
        : null;
    const prev = playlist?.videos.find((item) => item.id === targetId);
    return {
      id: targetId,
      title: courseNeighbor?.title ?? prev?.title ?? 'Previous lecture',
      topicTitle: courseNeighbor?.topicTitle,
    };
  }, [activeCustomPlaylist, customQueueItems, playlist?.videos, video]);

  const customQueueQuery = activeCustomPlaylist
    ? `?customPlaylist=${encodeURIComponent(activeCustomPlaylist.id)}`
    : '';

  const handleNext = useCallback(
    (autoplay: boolean) => {
      const nextId = nextVideo?.id ?? null;
      if (!nextId) {
        return;
      }
      navigate(`/watch/${nextId}${customQueueQuery}`, {
        state: autoplay ? { autoplay: true } : undefined,
      });
    },
    [customQueueQuery, navigate, nextVideo],
  );

  const handlePrev = useCallback(() => {
    const prevId = prevVideo?.id ?? null;
    if (!prevId) {
      return;
    }
    navigate(`/watch/${prevId}${customQueueQuery}`, { state: { autoplay: true } });
  }, [customQueueQuery, navigate, prevVideo]);

  const handleRequestNote = useCallback((timestampSec: number) => {
    setQuickNoteTime(timestampSec);
    setActiveTab('notes');
  }, []);

  const handleAddNoteFromTab = useCallback(() => {
    playerRef.current?.pause();
    const current = Math.max(0, Math.floor(playerRef.current?.getCurrentTime() ?? 0));
    setQuickNoteTime(current);
    setActiveTab('notes');
  }, []);

  const handleOptimize = useCallback(() => {
    if (!video) {
      return;
    }
    setOptimizeError(null);
    optimize.mutate(video.id, {
      onError: (error) => {
        setOptimizeError(
          error instanceof Error ? error.message : 'Unable to start optimization.',
        );
      },
    });
  }, [optimize, video]);

  if (videoQuery.isLoading || (video && playlistQuery.isLoading)) {
    return (
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0">
            <div className="aspect-video w-full animate-pulse rounded-xl bg-bg-elevated" />
            <div className="mt-4 h-6 w-3/4 animate-pulse rounded bg-bg-elevated" />
            <div className="mt-2 h-4 w-1/2 animate-pulse rounded bg-bg-elevated" />
            <div className="mt-5 h-56 w-full animate-pulse rounded-xl bg-bg-surface" />
          </div>
          <div className="hidden h-[520px] animate-pulse rounded-xl bg-bg-surface xl:block" />
        </div>
      </div>
    );
  }

  if (videoQuery.isError || !video) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center justify-center rounded-xl border border-border-subtle bg-bg-surface px-6 py-16 text-center">
        <AlertTriangle className="h-8 w-8 text-status-warning" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-text-primary">Lecture unavailable</h1>
        <p className="mt-1.5 text-sm text-text-secondary">
          {videoQuery.error instanceof Error
            ? videoQuery.error.message
            : 'This lecture could not be found in your local library.'}
        </p>
        <Link
          to="/courses"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-accent-primary px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Back to Courses
        </Link>
      </div>
    );
  }

  if (playlistQuery.isError || !playlist) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center justify-center rounded-xl border border-border-subtle bg-bg-surface px-6 py-16 text-center">
        <AlertTriangle className="h-8 w-8 text-status-warning" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-text-primary">Playlist unavailable</h1>
        <p className="mt-1.5 text-sm text-text-secondary">
          {playlistQuery.error instanceof Error
            ? playlistQuery.error.message
            : 'The playlist for this lecture is missing.'}
        </p>
        <button
          type="button"
          onClick={() => void playlistQuery.refetch()}
          className="mt-5 rounded-lg border border-border-subtle bg-bg-elevated px-3.5 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-hover"
        >
          Retry
        </button>
      </div>
    );
  }

  const selectedDoc =
    video.documents.find((doc) => doc.id === selectedDocId) ?? video.documents[0] ?? null;
  const isOptimizing = optimize.isPending || video.optimizationStatus === 'running';
  const optimizationError =
    optimizeError ?? video.optimizationError ?? null;
  const driveMissing = video.isMissing || !playlist.isOnline;

  const isDriveVideo = video.sourceType === 'GDRIVE' || playlist.sourceType === 'GDRIVE';
  const optimizeBanner =
    !isDriveVideo && !video.isBrowserCompatible && !video.hasOptimizedCopy ? (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-warning/40 bg-status-warning/10 px-4 py-3 text-sm text-status-warning">
        <div className="flex min-w-0 items-start gap-2.5">
          {isOptimizing ? (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="font-medium">
              {(video.containerFormat ?? 'Video').toUpperCase()}/Unsupported Codec detected —{' '}
              {isOptimizing
                ? 'optimizing to browser-native MP4 in the background...'
                : 'playing via live stream.'}
            </p>
            {optimizationError && (
              <p className="mt-1 break-words text-xs text-status-danger">{optimizationError}</p>
            )}
          </div>
        </div>
        {!isOptimizing && (
          <button
            type="button"
            onClick={handleOptimize}
            className="shrink-0 rounded-lg border border-status-warning/50 bg-bg-surface px-3 py-1.5 text-xs font-medium text-status-warning transition-colors hover:bg-status-warning/15"
          >
            Optimize to MP4
          </button>
        )}
      </div>
    ) : null;

  const playerSection = (
    <div>
      <div className={theaterMode ? '-mx-4 sm:-mx-6' : ''}>
        <CustomVideoPlayer
          key={video.id}
          ref={playerRef}
          video={video}
          notes={video.notes}
          nextVideo={nextVideo}
          prevVideo={prevVideo}
          onNext={handleNext}
          onPrev={handlePrev}
          onSpeedChange={handleSpeedChange}
          onRequestNote={handleRequestNote}
          theaterMode={theaterMode}
          onToggleTheater={toggleTheaterMode}
          initialPositionSec={initialPositionSec}
          autoPlay={autoPlay}
          autoplayNext
          silenceSettings={silenceSettings}
          onSilenceChange={handleSilenceChange}
        />
      </div>
      {optimizeBanner}
    </div>
  );

  const actionSection = (
    <div className="mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold leading-snug text-text-primary sm:text-xl">
            {video.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
            {isDriveVideo && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-accent-primary/30 bg-accent-primary/10 px-2 py-0.5 text-[10px] font-medium text-accent-primary"
                title="Streaming from Google Drive"
              >
                <Cloud className="h-3 w-3" aria-hidden="true" />
                Cloud
              </span>
            )}
            <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium">
              {playlist.examTag}
            </span>
            <span className="rounded-full border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[10px] font-medium">
              {playlist.subject}
            </span>
            <span>{playlist.teacher}</span>
            <span className="font-mono tabular-nums">{formatTime(video.durationSec)}</span>
            {video.hasOptimizedCopy && (
              <span className="inline-flex items-center gap-1 rounded-full border border-status-complete/30 bg-status-complete/10 px-2 py-0.5 text-[10px] font-medium text-status-complete">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                MP4 Optimized
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            title="Playlist speed memory"
            className="inline-flex items-center gap-1.5 rounded-lg border border-accent-primary/30 bg-accent-primary/10 px-2.5 py-2 font-mono text-xs font-medium tabular-nums text-accent-primary"
          >
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
            {formatSpeed(activeSpeed)}
          </span>
          <button
            type="button"
            onClick={() =>
              toggleComplete.mutate({
                videoId: video.id,
                isCompleted: !video.progress?.isCompleted,
              })
            }
            disabled={toggleComplete.isPending}
            aria-pressed={Boolean(video.progress?.isCompleted)}
            title={
              video.progress?.isCompleted
                ? 'Mark as unwatched'
                : 'Mark as completed'
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors disabled:opacity-60 ${
              video.progress?.isCompleted
                ? 'border-status-complete/50 bg-status-complete/15 text-status-complete'
                : 'border-border-subtle bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary'
            }`}
          >
            {toggleComplete.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : video.progress?.isCompleted ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Circle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {video.progress?.isCompleted ? 'Completed' : 'Mark Complete'}
          </button>
          <button
            type="button"
            onClick={() => setAddToPlaylistOpen(true)}
            title="Add to custom playlist"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-2.5 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Add to Playlist
          </button>
          <button
            type="button"
            onClick={() => setPdfSplitOpen((value) => !value)}
            disabled={!selectedDoc}
            aria-pressed={pdfSplitOpen && Boolean(selectedDoc)}
            title={
              selectedDoc
                ? 'Open paired PDF beside the video'
                : 'No paired PDFs or documents for this playlist'
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              pdfSplitOpen && selectedDoc
                ? 'border-accent-primary/50 bg-accent-primary/15 text-accent-primary'
                : 'border-border-subtle bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
            PDF Split
          </button>
          <button
            type="button"
            onClick={toggleTheaterMode}
            aria-pressed={theaterMode}
            title="Theater mode (T)"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
              theaterMode
                ? 'border-accent-primary/50 bg-accent-primary/15 text-accent-primary'
                : 'border-border-subtle bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary'
            }`}
          >
            <MonitorPlay className="h-3.5 w-3.5" aria-hidden="true" />
            Theater
          </button>
        </div>
      </div>
    </div>
  );

  const tabsSection = (
    <section className="mt-5 overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
      <div
        role="tablist"
        aria-label="Lecture study materials"
        className="flex items-center gap-1 overflow-x-auto border-b border-border-subtle px-2 sm:px-3"
      >
        {(
          [
            { key: 'notes', label: 'Notes & Bookmarks', count: video.notes.length },
            { key: 'pdfs', label: 'PDF Materials', count: video.documents.length },
            { key: 'overview', label: 'Overview', count: null },
          ] as Array<{ key: WatchTab; label: string; count: number | null }>
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={`relative flex shrink-0 items-center gap-1.5 px-3 py-3 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary ${
                active
                  ? 'text-accent-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {tab.label}
              {tab.count !== null && (
                <span className="rounded-full bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-text-secondary">
                  {tab.count}
                </span>
              )}
              {active && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent-primary" />
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4">
        {activeTab === 'notes' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-text-secondary">
                Click a timestamp to jump. Press{' '}
                <kbd className="rounded border border-border-subtle bg-bg-elevated px-1 py-0.5 font-mono text-[10px] text-text-primary">
                  N
                </kbd>{' '}
                while watching to save a quick note.
              </p>
              <button
                type="button"
                onClick={handleAddNoteFromTab}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-bg-hover"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add note at current time
              </button>
            </div>

            {video.notes.length === 0 ? (
              <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-base/40 px-6 py-10 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-bg-elevated text-text-secondary">
                  <StickyNote className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-medium text-text-primary">No notes yet</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-text-secondary">
                  Press <span className="font-mono text-text-primary">N</span> during the lecture
                  to bookmark a formula, trick, PYQ, or doubt at the exact second.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {video.notes.map((note) => {
                  const meta = noteTagMeta(note.tag);
                  return (
                    <div
                      key={note.id}
                      className="flex items-start gap-3 rounded-lg border border-border-subtle bg-bg-base/40 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => playerRef.current?.seekTo(note.timestampSec)}
                        title={`Jump to ${formatTime(note.timestampSec)}`}
                        className="shrink-0 rounded-md border border-accent-primary/30 bg-accent-primary/10 px-2 py-1 font-mono text-[11px] font-medium tabular-nums text-accent-primary transition-colors hover:bg-accent-primary/20"
                      >
                        {formatTime(note.timestampSec)}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-text-primary">{note.title}</p>
                          <span
                            className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                            style={{ borderColor: meta.color, color: meta.color }}
                          >
                            {meta.label}
                          </span>
                        </div>
                        {note.content && (
                          <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-text-secondary">
                            {note.content}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteNote.mutate(note.id)}
                        disabled={deleteNote.isPending}
                        aria-label={`Delete note ${note.title}`}
                        title="Delete note"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-status-danger/10 hover:text-status-danger disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'pdfs' && (
          <div>
            {video.documents.length === 0 || !selectedDoc ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-bg-base/40 px-6 py-10 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-bg-elevated text-text-secondary">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-medium text-text-primary">
                  No study documents paired
                </p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-text-secondary">
                  Place PDFs, images, or TXT notes beside the lecture videos or in a Notes/ or
                  PDF/ subfolder, then rescan.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {video.documents.map((doc) => {
                      const active = doc.id === selectedDoc.id;
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setSelectedDocId(doc.id)}
                          title={doc.fileName}
                          className={`max-w-[220px] truncate rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                              : 'border-border-subtle bg-bg-elevated text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                          }`}
                        >
                          {doc.title}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPdfSplitOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-bg-hover"
                    >
                      <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
                      Open Side-by-Side
                    </button>
                    <a
                      href={`/api/stream/doc/${encodeURIComponent(selectedDoc.id)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-bg-hover"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Open in New Tab
                    </a>
                  </div>
                </div>
                <div className="mt-3 overflow-hidden rounded-lg border border-border-subtle bg-bg-base">
                  <DocumentPreview
                    doc={selectedDoc}
                    className={selectedDoc.fileType === 'image' ? 'max-h-[560px]' : 'h-[560px]'}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'overview' && (
          <dl className="grid gap-x-6 gap-y-3 text-xs sm:grid-cols-2">
            {[
              ['Playlist', playlist.title],
              ['Exam', playlist.examTag],
              ['Subject', playlist.subject],
              ['Teacher', playlist.teacher],
              ['File name', video.fileName],
              ['Container', (video.containerFormat ?? 'Unknown').toUpperCase()],
              [
                'Codecs',
                `${video.videoCodec ? video.videoCodec.toUpperCase() : '—'} video / ${
                  video.audioCodec ? video.audioCodec.toUpperCase() : '—'
                } audio`,
              ],
              [
                'Resolution',
                video.width && video.height ? `${video.width} × ${video.height}` : 'Unknown',
              ],
              ['Duration', formatTime(video.durationSec)],
              ['Size', formatBytes(video.fileSizeBytes)],
              ['Paired documents', String(video.documents.length)],
              ['Timestamp notes', String(video.notes.length)],
              ['Root folder', playlist.rootFolderName],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[11px] uppercase tracking-wider text-text-muted">{label}</dt>
                <dd className="mt-0.5 break-words text-text-primary">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );

  const currentTopicTitle =
    video.courseTopics.find((topic) => topic.id === playlist.id)?.title ?? playlist.title;

  const courseSwitcher = (
    <CourseTopicSwitcher
      courseKey={video.courseKey || playlist.courseKey}
      courseTitle={video.courseTitle || playlist.courseTitle || playlist.title}
      currentTopicTitle={currentTopicTitle}
      topics={video.courseTopics}
    />
  );

  const sidePanel =
    pdfSplitOpen && selectedDoc ? (
      <div className="flex h-[calc(100vh-6.5rem)] flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
        <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-text-primary">PDF Materials</p>
            <p className="truncate text-[11px] text-text-muted" title={selectedDoc.fileName}>
              {selectedDoc.fileName}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {video.documents.length > 1 && (
              <select
                value={selectedDoc.id}
                onChange={(event) => setSelectedDocId(event.target.value)}
                aria-label="Select study document"
                className="h-8 max-w-[140px] rounded-lg border border-border-subtle bg-bg-surface px-2 text-[11px] text-text-primary focus:border-accent-primary focus:outline-none"
              >
                {video.documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
            )}
            <a
              href={`/api/stream/doc/${encodeURIComponent(selectedDoc.id)}`}
              target="_blank"
              rel="noreferrer"
              title="Open in new tab"
              aria-label="Open document in new tab"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => setPdfSplitOpen(false)}
              title="Back to playlist queue"
              aria-label="Close side-by-side PDF viewer"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 bg-bg-base">
          <DocumentPreview doc={selectedDoc} className="h-full" />
        </div>
      </div>
    ) : (
      <PlaylistQueuePanel
        playlist={playlist}
        currentVideoId={video.id}
        activeSpeed={activeSpeed}
        customPlaylist={activeCustomPlaylist}
      />
    );

  return (
    <div className={`mx-auto w-full ${theaterMode ? 'max-w-none' : 'max-w-[1400px]'}`}>
      {driveMissing && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-status-warning/40 bg-status-warning/10 px-4 py-3 text-sm text-status-warning">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            This lecture drive appears offline or the video file is missing. Reconnect the drive
            and rescan from Settings to restore playback.
          </p>
        </div>
      )}

      {theaterMode ? (
        <div>
          {playerSection}
          <div className="mt-4 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
            <div className="min-w-0">
              {actionSection}
              {tabsSection}
            </div>
            <div className="min-w-0 space-y-3 xl:sticky xl:top-20">
              {courseSwitcher}
              {sidePanel}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0">
            {playerSection}
            {actionSection}
            {tabsSection}
          </div>
          <div className="min-w-0 space-y-3 xl:sticky xl:top-20">
            {courseSwitcher}
            {sidePanel}
          </div>
        </div>
      )}

      <QuickNotePopover
        open={quickNoteTime !== null}
        videoId={video.id}
        timestampSec={quickNoteTime ?? 0}
        onClose={() => setQuickNoteTime(null)}
      />
      <AddToCustomPlaylistModal
        open={addToPlaylistOpen}
        videoId={video.id}
        videoTitle={video.title}
        onClose={() => setAddToPlaylistOpen(false)}
      />
    </div>
  );
}
