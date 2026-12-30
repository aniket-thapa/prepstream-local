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
  playlistCount: number;
  videoCount: number;
}

interface RootFolderWithPlaylists extends RootFolder {
  playlists: Array<{ _count: { videos: number } }>;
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
    playlistCount: folder.playlists.length,
    videoCount: folder.playlists.reduce((sum, playlist) => sum + playlist._count.videos, 0),
  };
}
