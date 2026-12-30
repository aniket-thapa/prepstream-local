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
