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
  localUrl: string;
  qrDataUrl: string | null;
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  activeProfile: ActiveProfile | null;
  timestamp: string;
}

export interface ProfileAppState {
  defaultPlaybackSpeed: number;
  autoplayNext: boolean;
  theaterMode: boolean;
  skipSilenceEnabled: boolean;
  skipSilenceSpeed: number;
  skipSilenceThresholdDb: number;
  skipSilenceMinMs: number;
  totalSilenceSavedSecs: number;
}

export interface ProfileDto extends ActiveProfile {
  createdAt: string;
  appState: ProfileAppState | null;
}

export interface CreateProfilePayload {
  name: string;
  avatarColor?: string;
  dailyGoalMins?: number;
}

export interface UpdateProfilePayload {
  name?: string;
  avatarColor?: string;
  dailyGoalMins?: number;
  appState?: Partial<ProfileAppState>;
}

export interface ProfileImportSummary {
  appStateImported?: boolean;
  playlistsMatched: number;
  playlistsUnmatched: number;
  progressImported: number;
  notesImported: number;
  customPlaylistsImported: number;
  customPlaylistItemsImported: number;
  unmatchedVideos: number;
}

export interface ProfileImportResponse {
  success: boolean;
  profileId: string;
  summary: ProfileImportSummary;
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
  sourceType: 'LOCAL' | 'GDRIVE' | string;
  driveAccountId: string | null;
  driveAccountEmail: string | null;
  driveFolderId: string | null;
  autoSyncIntervalMins: number;
  folderMode: 'SINGLE_COURSE' | 'MULTI_COURSE' | string;
  defaultTeacher: string;
  playlistCount: number;
  videoCount: number;
}

export type FolderMode = 'SINGLE_COURSE' | 'MULTI_COURSE';

export interface AddFolderPayload {
  absPath: string;
  name?: string;
  defaultExam?: string;
  defaultSubject?: string;
  defaultTeacher?: string;
  folderMode?: FolderMode;
}

export interface UpdateFolderPayload {
  name?: string;
  folderMode?: FolderMode;
  defaultExam?: string | null;
  defaultSubject?: string | null;
  defaultTeacher?: string;
  autoSyncIntervalMins?: number;
}

export interface SyncStatus {
  isScanning: boolean;
  isDriveSyncing?: boolean;
  totalFiles: number;
  processedFiles: number;
  pendingThumbnails: number;
  currentItem: string | null;
}

export interface PlaylistSummary {
  id: string;
  rootFolderId: string;
  rootFolderName: string;
  sourceType: 'LOCAL' | 'GDRIVE' | string;
  title: string;
  folderPath: string;
  examTag: string;
  subject: string;
  teacher: string;
  preferredSpeed: number;
  isPinned: boolean;
  silenceThresholdDb: number | null;
  courseKey: string;
  courseTitle: string;
  relativePath: string;
  sortOrder: number;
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
  silenceThresholdDb?: number | null;
}

export interface PlaylistFilters {
  examTag?: string;
  subject?: string;
  teacher?: string;
  sourceType?: 'LOCAL' | 'GDRIVE';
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
  sourceType: 'LOCAL' | 'GDRIVE' | string;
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
  sourceType?: 'LOCAL' | 'GDRIVE' | string;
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

export interface CourseSummary {
  courseKey: string;
  title: string;
  rootFolderId: string;
  sourceType: 'LOCAL' | 'GDRIVE' | string;
  examTag: string;
  subject: string;
  teacher: string;
  isOnline: boolean;
  isPinned: boolean;
  topicCount: number;
  totalVideos: number;
  completedVideos: number;
  progressPercent: number;
  totalDurationSec: number;
  remainingDurationSec: number;
  remainingAtSpeedSec: number;
  remainingAt2xSec: number;
  documentCount: number;
  preferredSpeed: number;
  coverThumbnailVideoId: string | null;
  lastOpenedAt: string | null;
  lastVideoId: string | null;
  singlePlaylistId: string | null;
  updatedAt: string;
}

export interface CourseFilters {
  examTag?: string;
  subject?: string;
  teacher?: string;
  sourceType?: 'LOCAL' | 'GDRIVE';
  search?: string;
  sort?: 'recent' | 'title' | 'progress' | 'remaining' | 'videos';
}

export interface UpdateCoursePayload {
  courseTitle?: string;
  examTag?: string;
  subject?: string;
  teacher?: string;
  preferredSpeed?: number;
  isPinned?: boolean;
}

export interface CourseDetail extends CourseSummary {
  topics: PlaylistDetail[];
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
  sourceType: 'LOCAL' | 'GDRIVE' | string;
  title: string;
  folderPath: string;
  examTag: string;
  subject: string;
  teacher: string;
  preferredSpeed: number;
  isPinned: boolean;
  silenceThresholdDb: number | null;
  courseKey: string;
  courseTitle: string;
  relativePath: string;
  sortOrder: number;
  isOnline: boolean;
  videoCount: number;
  documentCount: number;
}

export interface VideoCourseTopic {
  id: string;
  title: string;
  relativePath: string;
  courseKey: string;
  courseTitle: string;
  sortOrder: number;
  sourceType: string;
  videoCount: number;
  completedCount: number;
  firstVideoId: string | null;
  resumeVideoId: string | null;
  isCurrent: boolean;
}

export interface CourseNeighborVideo {
  id: string;
  title: string;
  topicTitle: string;
}

export interface VideoDetail {
  id: string;
  playlistId: string;
  sourceType: 'LOCAL' | 'GDRIVE' | string;
  driveFileId?: string | null;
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
  courseKey: string;
  courseTitle: string;
  courseTopics: VideoCourseTopic[];
  nextCourseVideoId: string | null;
  prevCourseVideoId: string | null;
  nextCourseVideo: CourseNeighborVideo | null;
  prevCourseVideo: CourseNeighborVideo | null;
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

export interface ProgressSavePayload {
  videoId: string;
  lastPositionSec: number;
  watchedDeltaSec?: number;
  silenceSavedDeltaSec?: number;
  profileId?: string;
}

export interface ProgressResponse {
  success: boolean;
  videoId: string;
  playlistId: string;
  autoCompleted: boolean;
  progress: PlaylistVideoProgress;
}

export interface ToggleCompleteResponse {
  success: boolean;
  videoId: string;
  playlistId: string;
  progress: PlaylistVideoProgress;
}

export interface HistoryVideoDto {
  id: string;
  playlistId: string;
  title: string;
  fileName: string;
  durationSec: number;
  thumbnailPath: string | null;
  isBrowserCompatible: boolean;
  isMissing: boolean;
}

export interface HistoryPlaylistDto {
  id: string;
  title: string;
  examTag: string;
  subject: string;
  teacher: string;
  isOnline: boolean;
}

export interface HistoryItem {
  id: string;
  videoId: string;
  playlistId: string;
  positionSec: number;
  watchedDeltaSec: number;
  watchedAt: string;
  isCompleted: boolean;
  progressPercent: number;
  video: HistoryVideoDto;
  playlist: HistoryPlaylistDto;
}

export interface HistoryResponse {
  items: HistoryItem[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}

export interface ContinueWatchingItem {
  videoId: string;
  title: string;
  playlistId: string;
  playlistTitle: string;
  courseKey: string;
  courseTitle: string;
  relativePath: string;
  examTag: string;
  subject: string;
  teacher: string;
  durationSec: number;
  lastPositionSec: number;
  progressPercent: number;
  thumbnailVideoId: string;
  updatedAt: string;
}

export interface HomeResponse {
  profile: ActiveProfile;
  continueWatching: ContinueWatchingItem | null;
  continueWatchingList: ContinueWatchingItem[];
  recentPlaylists: PlaylistSummary[];
  pinnedPlaylists: PlaylistSummary[];
  todayStats: {
    dateStr: string;
    studiedSec: number;
    goalMins: number;
    goalSec: number;
    goalPercent: number;
    currentStreak: number;
    longestStreak: number;
  };
}

export interface NoteWithContext extends BookmarkNoteDto {
  videoTitle: string;
  videoFileName: string;
  durationSec: number;
  playlistId: string;
  playlistTitle: string;
  subject: string;
  examTag: string;
  teacher: string;
  thumbnailVideoId: string;
}

export interface UpdateNotePayload {
  title?: string;
  content?: string;
  tag?: NoteTag;
}

export interface NotesFilters {
  videoId?: string;
  playlistId?: string;
  subject?: string;
  examTag?: string;
  tag?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface CustomPlaylistVideoDto {
  id: string;
  playlistId: string;
  title: string;
  fileName: string;
  durationSec: number;
  thumbnailPath: string | null;
  isBrowserCompatible: boolean;
  isMissing: boolean;
  playlistTitle: string;
  examTag: string;
  subject: string;
  teacher: string;
  progress: PlaylistVideoProgress | null;
}

export interface CustomPlaylistItemDto {
  id: string;
  customPlaylistId: string;
  videoId: string;
  sortOrder: number;
  addedAt: string;
  video: CustomPlaylistVideoDto;
}

export interface CustomPlaylistDto {
  id: string;
  title: string;
  description: string;
  isSystem: boolean;
  itemCount: number;
  completedCount: number;
  totalDurationSec: number;
  createdAt: string;
  updatedAt: string;
  items: CustomPlaylistItemDto[];
}

export interface SearchVideoResult {
  id: string;
  title: string;
  fileName: string;
  durationSec: number;
  playlistId: string;
  playlistTitle: string;
  examTag: string;
  subject: string;
  teacher: string;
  isMissing: boolean;
}

export interface SearchPlaylistResult {
  id: string;
  title: string;
  examTag: string;
  subject: string;
  teacher: string;
  videoCount: number;
  isOnline: boolean;
  firstVideoId: string | null;
}

export interface SearchNoteResult {
  id: string;
  videoId: string;
  timestampSec: number;
  title: string;
  content: string;
  tag: string;
  videoTitle: string;
  playlistTitle: string;
  subject: string;
  examTag: string;
}

export interface SearchDocumentResult {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
  playlistId: string;
  playlistTitle: string;
  subject: string;
  examTag: string;
}

export interface SearchResponse {
  videos: SearchVideoResult[];
  playlists: SearchPlaylistResult[];
  notes: SearchNoteResult[];
  documents: SearchDocumentResult[];
}

export interface AnalyticsHeatmapDay {
  date: string;
  seconds: number;
  minutes: number;
  level: number;
}

export interface AnalyticsSubjectSlice {
  subject: string;
  seconds: number;
  hours: number;
  percent: number;
}

export interface AnalyticsResponse {
  currentStreak: number;
  longestStreak: number;
  todayStudySec: number;
  dailyGoalMins: number;
  todayGoalPercent: number;
  totalStudySec: number;
  totalHours: number;
  totalCompletedVideos: number;
  totalSilenceSavedSecs: number;
  todaySilenceSavedSecs: number;
  heatmap: AnalyticsHeatmapDay[];
  subjects: AnalyticsSubjectSlice[];
  generatedAt: string;
}

export interface GoogleDriveConfigDto {
  configured: boolean;
  clientIdMasked: string;
  redirectUri: string;
}

export interface GoogleDriveAccountDto {
  id: string;
  email: string;
  displayName: string;
  isConnected: boolean;
  rootCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DriveFolderBrowseItem {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  alreadyAdded: boolean;
}

export interface DriveFolderBrowseResponse {
  mode: 'mydrive' | 'shared';
  parentId: string | null;
  files: DriveFolderBrowseItem[];
  nextPageToken: string | null;
}

export interface DriveFolderBrowseParams {
  mode?: 'mydrive' | 'shared';
  parentId?: string;
  search?: string;
}

export interface AddDriveFolderPayload {
  accountId: string;
  driveFolderId: string;
  name?: string;
  defaultExam?: string;
  defaultSubject?: string;
  defaultTeacher?: string;
  folderMode?: FolderMode;
  autoSyncIntervalMins?: number;
}

export interface DriveSyncTriggerResponse {
  started: boolean;
  rootId: string;
  playlistId?: string;
  isScanning: boolean;
}

export interface DriveDisconnectResponse {
  success: boolean;
  id: string;
  disconnected: boolean;
  rootsRemoved: number;
}

export interface DurationBackfillResponse {
  id: string;
  durationSec: number;
}
