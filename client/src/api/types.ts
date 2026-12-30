export interface ActiveProfile {
  id: string;
  name: string;
  avatarColor: string;
  dailyGoalMins: number;
}

export interface HealthResponse {
  status: string;
  version: string;
  port: number;
  lanUrl: string | null;
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  activeProfile: ActiveProfile | null;
  timestamp: string;
}

export interface DirectoryEntry {
  name: string;
  path: string;
  isDirectory: boolean;
}

export interface BrowseResponse {
  path: string | null;
  parentPath: string | null;
  entries: DirectoryEntry[];
}

export interface RootFolder {
  id: string;
  name: string;
  absPath: string;
  defaultExam: string | null;
  defaultSubject: string | null;
  isOnline: boolean;
  lastScannedAt: string | null;
  createdAt: string;
  playlistCount: number;
  videoCount: number;
}

export interface AddFolderPayload {
  absPath: string;
  name?: string;
  defaultExam?: string;
  defaultSubject?: string;
}

export interface SyncStatus {
  isScanning: boolean;
  totalFiles: number;
  processedFiles: number;
  pendingThumbnails: number;
  currentItem: string | null;
}

export interface PlaylistSummary {
  id: string;
  rootFolderId: string;
  rootFolderName: string;
  title: string;
  folderPath: string;
  examTag: string;
  subject: string;
  teacher: string;
  preferredSpeed: number;
  isPinned: boolean;
  isOnline: boolean;
  lastOpenedAt: string | null;
  createdAt: string;
  updatedAt: string;
  videoCount: number;
  completedCount: number;
  progressPercent: number;
  totalDurationSec: number;
  remainingSec: number;
  remainingAtSpeedSec: number;
  remainingAt2xSec: number;
  documentCount: number;
  thumbnailVideoId: string | null;
}

export interface UpdatePlaylistPayload {
  title?: string;
  examTag?: string;
  subject?: string;
  teacher?: string;
  preferredSpeed?: number;
  isPinned?: boolean;
}

export interface PlaylistFilters {
  examTag?: string;
  subject?: string;
  teacher?: string;
  search?: string;
  sort?: 'recent' | 'title' | 'progress' | 'remaining' | 'videos';
}

export interface PlaylistVideoProgress {
  lastPositionSec: number;
  maxWatchedSec: number;
  isCompleted: boolean;
  completedAt: string | null;
  updatedAt: string;
}

export interface PlaylistVideo {
  id: string;
  playlistId: string;
  title: string;
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  containerFormat: string | null;
  isBrowserCompatible: boolean;
  thumbnailPath: string | null;
  sortOrder: number;
  isMissing: boolean;
  createdAt: string;
  updatedAt: string;
  progress: PlaylistVideoProgress | null;
  noteCount: number;
}

export interface StudyDocumentDto {
  id: string;
  playlistId: string;
  title: string;
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  isMissing: boolean;
  createdAt: string;
}

export interface PlaylistDetail extends PlaylistSummary {
  videos: PlaylistVideo[];
  documents: StudyDocumentDto[];
}

export interface RescanResponse {
  started: boolean;
  folderId: string | null;
  status: SyncStatus;
}

export type NoteTag = 'FORMULA' | 'DOUBT' | 'REVISION' | 'PYQ' | 'TRICK';

export interface BookmarkNoteDto {
  id: string;
  videoId: string;
  timestampSec: number;
  title: string;
  content: string;
  tag: NoteTag | string;
  createdAt: string;
  updatedAt: string;
}

export type OptimizationStatus = 'idle' | 'running' | 'done' | 'error';

export interface VideoDetailPlaylist {
  id: string;
  rootFolderId: string;
  rootFolderName: string;
  title: string;
  folderPath: string;
  examTag: string;
  subject: string;
  teacher: string;
  preferredSpeed: number;
  isPinned: boolean;
  isOnline: boolean;
  videoCount: number;
  documentCount: number;
}

export interface VideoDetail {
  id: string;
  playlistId: string;
  title: string;
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  containerFormat: string | null;
  isBrowserCompatible: boolean;
  hasOptimizedCopy: boolean;
  optimizationStatus: OptimizationStatus;
  optimizationError: string | null;
  thumbnailPath: string | null;
  sortOrder: number;
  isMissing: boolean;
  createdAt: string;
  updatedAt: string;
  progress: PlaylistVideoProgress | null;
  noteCount: number;
  notes: BookmarkNoteDto[];
  playlist: VideoDetailPlaylist;
  documents: StudyDocumentDto[];
  nextVideoId: string | null;
  prevVideoId: string | null;
}

export interface OptimizeVideoResponse {
  videoId: string;
  status: OptimizationStatus;
  started: boolean;
  optimization: {
    status: OptimizationStatus;
    error: string | null;
    hasOptimizedCopy: boolean;
  };
}

export interface CreateNotePayload {
  videoId: string;
  timestampSec: number;
  title: string;
  content: string;
  tag: NoteTag;
}
