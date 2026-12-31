import type { RootFolder } from '@prisma/client';

/** Converts Prisma BigInt columns to JSON-safe numbers. */
export function bigIntToNumber(value: bigint): number {
  return Number(value);
}

export interface RootFolderDto {
  id: string;
  name: string;
  absPath: string;
  defaultExam: string | null;
  defaultSubject: string | null;
  isOnline: boolean;
  lastScannedAt: string | null;
  createdAt: string;
  sourceType: string;
  driveAccountId: string | null;
  driveAccountEmail: string | null;
  driveFolderId: string | null;
  autoSyncIntervalMins: number;
  folderMode: string;
  defaultTeacher: string;
  playlistCount: number;
  videoCount: number;
}

interface RootFolderWithPlaylists extends RootFolder {
  playlists: Array<{ _count: { videos: number } }>;
  driveAccount?: { email: string } | null;
}

export function toRootFolderDto(folder: RootFolderWithPlaylists): RootFolderDto {
  return {
    id: folder.id,
    name: folder.name,
    absPath: folder.absPath,
    defaultExam: folder.defaultExam,
    defaultSubject: folder.defaultSubject,
    isOnline: folder.isOnline,
    lastScannedAt: folder.lastScannedAt ? folder.lastScannedAt.toISOString() : null,
    createdAt: folder.createdAt.toISOString(),
    sourceType: folder.sourceType,
    driveAccountId: folder.driveAccountId,
    driveAccountEmail: folder.driveAccount?.email ?? null,
    driveFolderId: folder.driveFolderId,
    autoSyncIntervalMins: folder.autoSyncIntervalMins,
    folderMode: folder.folderMode,
    defaultTeacher: folder.defaultTeacher,
    playlistCount: folder.playlists.length,
    videoCount: folder.playlists.reduce((sum, playlist) => sum + playlist._count.videos, 0),
  };
}
