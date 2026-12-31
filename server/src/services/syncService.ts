import fs from 'node:fs';
import path from 'node:path';
import type { Playlist, RootFolder } from '@prisma/client';
import {
  DOCUMENT_EXTENSIONS,
  IGNORED_DIRECTORY_NAMES,
  VIDEO_EXTENSIONS,
} from '../config/env.js';
import { prisma } from '../db/prisma.js';
import {
  computeCourseGrouping,
  getLocalRelativeSegments,
  sortCourseTopicsForRoot,
} from '../utils/courseGrouping.js';
import { naturalCompare } from '../utils/naturalSort.js';
import { computeFileHash } from './hashService.js';
import {
  enqueueThumbnail,
  getMediaAvailability,
  getThumbnailQueueStats,
  probeVideo,
  thumbnailAbsolutePath,
  thumbnailRelativePath,
} from './mediaService.js';

export interface SyncStatus {
  isScanning: boolean;
  totalFiles: number;
  processedFiles: number;
  pendingThumbnails: number;
  currentItem: string | null;
}

const state = {
  isScanning: false,
  totalFiles: 0,
  processedFiles: 0,
  currentItem: null as string | null,
};

const pendingFolders = new Set<string>();
let pendingAll = false;
let activeRun: Promise<void> | null = null;

export function getSyncStatus(): SyncStatus {
  const queue = getThumbnailQueueStats();
  return {
    isScanning: state.isScanning || pendingAll || pendingFolders.size > 0,
    totalFiles: state.totalFiles,
    processedFiles: state.processedFiles,
    pendingThumbnails: queue.pending + queue.active,
    currentItem: state.currentItem,
  };
}

/** Queues a sync for one root folder, or all roots when folderId is omitted. */
export function triggerSync(folderId?: string): Promise<void> {
  if (folderId) {
    pendingFolders.add(folderId);
  } else {
    pendingAll = true;
  }

  if (!activeRun) {
    state.isScanning = true;
    activeRun = drainSyncQueue().finally(() => {
      activeRun = null;
      state.isScanning = false;
      state.currentItem = null;
      if (pendingAll || pendingFolders.size > 0) {
        void triggerSync();
      }
    });
  }
  return activeRun;
}

async function drainSyncQueue(): Promise<void> {
  while (pendingAll || pendingFolders.size > 0) {
    const runAll = pendingAll;
    const ids = [...pendingFolders];
    pendingAll = false;
    pendingFolders.clear();

    let folders: RootFolder[];
    if (runAll) {
      folders = await prisma.rootFolder.findMany({
        where: { sourceType: 'LOCAL', isRemoved: false },
        orderBy: { createdAt: 'asc' },
      });
    } else if (ids.length > 0) {
      folders = await prisma.rootFolder.findMany({
        where: { id: { in: ids }, sourceType: 'LOCAL', isRemoved: false },
        orderBy: { createdAt: 'asc' },
      });
    } else {
      continue;
    }

    state.totalFiles = 0;
    state.processedFiles = 0;
    try {
      for (const folder of folders) {
        await syncRootFolder(folder);
      }
    } catch (error) {
      console.error('[sync] Scan failed:', error);
    } finally {
      state.currentItem = null;
    }
  }
}

function cleanLabel(raw: string): string {
  const cleaned = raw.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length > 0 ? cleaned : raw;
}

function inferPlaylistMetadata(root: RootFolder, folderPath: string) {
  let examTag = root.defaultExam ?? 'General';
  let subject = root.defaultSubject ?? 'Uncategorized';

  const segments = getLocalRelativeSegments(root.absPath, folderPath);
  if (segments.length >= 2) {
    if (!root.defaultExam) {
      examTag = cleanLabel(segments[0] ?? '') || examTag;
    }
    if (!root.defaultSubject) {
      subject = cleanLabel(segments[segments.length - 2] ?? '') || subject;
    }
  }

  return { examTag, subject };
}

async function ensurePlaylist(root: RootFolder, folderPath: string): Promise<Playlist | null> {
  const resolved = path.resolve(folderPath);
  const grouping = computeCourseGrouping(
    root,
    getLocalRelativeSegments(root.absPath, resolved),
  );
  const existing = await prisma.playlist.findUnique({ where: { folderPath: resolved } });
  if (existing) {
    if (existing.rootFolderId !== root.id) {
      console.warn(
        `[sync] Skipping ${resolved}: playlist ${existing.id} belongs to another registered root`,
      );
      return null;
    }
    const preserveTitle = existing.titleOverridden && existing.title.trim().length > 0;
    const preserveCourseTitle =
      existing.courseTitleOverridden && existing.courseTitle.trim().length > 0;
    const nextCourseTitle = preserveCourseTitle
      ? existing.courseTitle
      : grouping.courseTitle;
    const needsGroupingUpdate =
      existing.courseKey !== grouping.courseKey ||
      !nextCourseTitle.trim() ||
      existing.courseTitle !== nextCourseTitle ||
      existing.relativePath !== grouping.relativePath;
    const nextTitle = preserveTitle ? existing.title : grouping.topicTitle;
    if (!existing.isOnline || existing.courseTitle !== nextCourseTitle || needsGroupingUpdate || nextTitle !== existing.title) {
      return prisma.playlist.update({
        where: { id: existing.id },
        data: {
          isOnline: true,
          courseKey: grouping.courseKey,
          courseTitle: nextCourseTitle,
          relativePath: grouping.relativePath,
          title: nextTitle,
        },
      });
    }
    return existing;
  }

  const metadata = inferPlaylistMetadata(root, resolved);
  return prisma.playlist.create({
    data: {
      rootFolderId: root.id,
      folderPath: resolved,
      title: grouping.topicTitle,
      examTag: metadata.examTag,
      subject: metadata.subject,
      teacher: root.defaultTeacher?.trim() || 'Unknown',
      isOnline: true,
      courseKey: grouping.courseKey,
      courseTitle: grouping.courseTitle,
      relativePath: grouping.relativePath,
    },
  });
}

interface WalkResult {
  videoFiles: string[];
  docFiles: string[];
}

async function walkDirectory(
  dirPath: string,
  result: WalkResult,
  skipDirs?: Set<string>,
): Promise<void> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  } catch (error) {
    console.warn(
      `[sync] Cannot read directory ${dirPath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (IGNORED_DIRECTORY_NAMES.has(entry.name)) {
        continue;
      }
      if (skipDirs?.has(path.resolve(fullPath))) {
        continue;
      }
      await walkDirectory(fullPath, result, skipDirs);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (VIDEO_EXTENSIONS.has(ext)) {
        result.videoFiles.push(path.resolve(fullPath));
      } else if (DOCUMENT_EXTENSIONS.has(ext)) {
        result.docFiles.push(path.resolve(fullPath));
      }
    }
  }
}

function findOwnerPlaylistDir(
  filePath: string,
  playlistDirs: Set<string>,
  rootAbs: string,
): string | null {
  let current = path.resolve(path.dirname(filePath));
  const resolvedRoot = path.resolve(rootAbs);
  while (true) {
    if (playlistDirs.has(current)) {
      return current;
    }
    if (current === resolvedRoot) {
      return null;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

function maybeQueueThumbnail(
  video: { id: string; filePath: string; durationSec: number; thumbnailPath: string | null },
  force: boolean,
): void {
  if (video.durationSec <= 0 || !getMediaAvailability().ffmpeg) {
    return;
  }
  const existingOnDisk = video.thumbnailPath
    ? fs.existsSync(thumbnailAbsolutePath(video.thumbnailPath))
    : false;
  if (existingOnDisk && !force) {
    return;
  }
  enqueueThumbnail({
    videoId: video.id,
    filePath: video.filePath,
    durationSec: video.durationSec,
  });
}

async function processVideo(params: {
  playlist: Playlist;
  filePath: string;
  sortOrder: number;
  seenVideoPaths: Set<string>;
}): Promise<void> {
  const { playlist, filePath, sortOrder, seenVideoPaths } = params;
  const resolvedPath = path.resolve(filePath);

  let stats: fs.Stats;
  try {
    stats = await fs.promises.stat(resolvedPath);
  } catch {
    return;
  }

  let fileHash: string;
  try {
    fileHash = await computeFileHash(resolvedPath);
  } catch (error) {
    console.warn(
      `[sync] Hash failed for ${path.basename(resolvedPath)}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return;
  }

  const fileName = path.basename(resolvedPath);
  const title = path.parse(fileName).name;
  const fileSizeBytes = BigInt(stats.size);

  const existingByPath = await prisma.video.findUnique({ where: { filePath: resolvedPath } });

  if (existingByPath) {
    const hashChanged = existingByPath.fileHash !== fileHash;
    const needsProbe =
      hashChanged || (existingByPath.durationSec === 0 && existingByPath.videoCodec === null);
    const metadata = needsProbe ? await probeVideo(resolvedPath) : null;

    const updated = await prisma.video.update({
      where: { id: existingByPath.id },
      data: {
        fileName,
        title,
        fileSizeBytes,
        fileHash,
        playlistId: playlist.id,
        sortOrder,
        isMissing: false,
        ...(metadata ?? {}),
      },
    });

    if (metadata && metadata.durationSec > 0 && getMediaAvailability().ffmpeg) {
      const thumbPath = updated.thumbnailPath ?? thumbnailRelativePath(updated.id);
      if (updated.thumbnailPath !== thumbPath) {
        await prisma.video.update({
          where: { id: updated.id },
          data: { thumbnailPath: thumbPath },
        });
      }
      maybeQueueThumbnail({ ...updated, thumbnailPath: thumbPath }, hashChanged);
    } else {
      maybeQueueThumbnail(updated, hashChanged);
    }

    seenVideoPaths.add(resolvedPath);
    return;
  }

  // Rename/move recovery: match a missing (or vanished) record by partial hash so
  // the Video ID stays stable and progress, notes, and history remain attached.
  const sameHashCandidates = await prisma.video.findMany({
    where: { fileHash },
    orderBy: { updatedAt: 'desc' },
  });
  const recoverable = sameHashCandidates.find(
    (candidate) =>
      candidate.filePath !== resolvedPath &&
      (candidate.isMissing || !fs.existsSync(candidate.filePath)),
  );

  if (recoverable) {
    const updated = await prisma.video.update({
      where: { id: recoverable.id },
      data: {
        filePath: resolvedPath,
        fileName,
        title,
        fileSizeBytes,
        fileHash,
        playlistId: playlist.id,
        sortOrder,
        isMissing: false,
      },
    });
    if (updated.durationSec > 0 && getMediaAvailability().ffmpeg) {
      const thumbPath = updated.thumbnailPath ?? thumbnailRelativePath(updated.id);
      if (updated.thumbnailPath !== thumbPath) {
        await prisma.video.update({
          where: { id: updated.id },
          data: { thumbnailPath: thumbPath },
        });
      }
      maybeQueueThumbnail({ ...updated, thumbnailPath: thumbPath }, false);
    }
    seenVideoPaths.add(resolvedPath);
    return;
  }

  const metadata = await probeVideo(resolvedPath);
  const created = await prisma.video.create({
    data: {
      playlistId: playlist.id,
      title,
      fileName,
      filePath: resolvedPath,
      fileHash,
      fileSizeBytes,
      durationSec: metadata.durationSec,
      width: metadata.width,
      height: metadata.height,
      videoCodec: metadata.videoCodec,
      audioCodec: metadata.audioCodec,
      containerFormat: metadata.containerFormat,
      isBrowserCompatible: metadata.isBrowserCompatible,
      sortOrder,
      isMissing: false,
    },
  });

  if (created.durationSec > 0 && getMediaAvailability().ffmpeg) {
    const thumbPath = thumbnailRelativePath(created.id);
    await prisma.video.update({
      where: { id: created.id },
      data: { thumbnailPath: thumbPath },
    });
    maybeQueueThumbnail({ ...created, thumbnailPath: thumbPath }, true);
  }

  seenVideoPaths.add(resolvedPath);
}

async function processDocument(params: {
  playlist: Playlist;
  filePath: string;
  seenDocPaths: Set<string>;
}): Promise<void> {
  const { playlist, filePath, seenDocPaths } = params;
  const resolvedPath = path.resolve(filePath);

  let stats: fs.Stats;
  try {
    stats = await fs.promises.stat(resolvedPath);
  } catch {
    return;
  }

  const fileName = path.basename(resolvedPath);
  const ext = path.extname(fileName).toLowerCase();
  const fileType = ext === '.pdf' ? 'pdf' : ext === '.txt' ? 'txt' : 'image';
  const title = path.parse(fileName).name;
  const fileSizeBytes = BigInt(stats.size);

  const existing = await prisma.studyDocument.findUnique({
    where: { filePath: resolvedPath },
  });

  if (existing) {
    await prisma.studyDocument.update({
      where: { id: existing.id },
      data: {
        playlistId: playlist.id,
        title,
        fileName,
        fileSizeBytes,
        fileType,
        isMissing: false,
      },
    });
  } else {
    await prisma.studyDocument.create({
      data: {
        playlistId: playlist.id,
        title,
        fileName,
        filePath: resolvedPath,
        fileSizeBytes,
        fileType,
        isMissing: false,
      },
    });
  }

  seenDocPaths.add(resolvedPath);
}

async function markRootOffline(root: RootFolder): Promise<void> {
  await prisma.rootFolder.update({
    where: { id: root.id },
    data: { isOnline: false },
  });
  await prisma.playlist.updateMany({
    where: { rootFolderId: root.id },
    data: { isOnline: false },
  });
}

async function syncRootFolder(root: RootFolder): Promise<void> {
  if (root.sourceType !== 'LOCAL' || root.isRemoved) {
    return;
  }
  const rootAbs = path.resolve(root.absPath);

  let rootIsDirectory = false;
  try {
    rootIsDirectory = fs.statSync(rootAbs).isDirectory();
  } catch {
    rootIsDirectory = false;
  }

  if (!rootIsDirectory) {
    await markRootOffline(root);
    return;
  }

  await prisma.rootFolder.update({
    where: { id: root.id },
    data: { isOnline: true },
  });

  const otherLocalRoots = await prisma.rootFolder.findMany({
    where: { sourceType: 'LOCAL', isRemoved: false, id: { not: root.id } },
    select: { absPath: true },
  });
  const nestedRootDirs = new Set(otherLocalRoots.map((item) => path.resolve(item.absPath)));
  const walk: WalkResult = { videoFiles: [], docFiles: [] };
  await walkDirectory(rootAbs, walk, nestedRootDirs);

  // Group videos by their containing directory; every such directory is a playlist.
  const videosByDir = new Map<string, string[]>();
  for (const videoPath of walk.videoFiles) {
    const dir = path.resolve(path.dirname(videoPath));
    const list = videosByDir.get(dir) ?? [];
    list.push(videoPath);
    videosByDir.set(dir, list);
  }

  const playlistDirs = new Set(videosByDir.keys());
  const docsByOwner = new Map<string, string[]>();
  for (const docPath of walk.docFiles) {
    const ownerDir = findOwnerPlaylistDir(docPath, playlistDirs, rootAbs);
    if (!ownerDir) {
      continue;
    }
    const list = docsByOwner.get(ownerDir) ?? [];
    list.push(docPath);
    docsByOwner.set(ownerDir, list);
  }

  const totalKnown =
    walk.videoFiles.length +
    [...docsByOwner.values()].reduce((sum, list) => sum + list.length, 0);
  state.totalFiles += totalKnown;

  const seenVideoPaths = new Set<string>();
  const seenDocPaths = new Set<string>();
  const scannedPlaylistDirs = new Set<string>();
  const playlistsByDir = new Map<string, Playlist>();

  for (const [dirPath, filePaths] of videosByDir) {
    const playlist = await ensurePlaylist(root, dirPath);
    if (!playlist) {
      continue;
    }
    playlistsByDir.set(dirPath, playlist);
    scannedPlaylistDirs.add(path.resolve(dirPath));

    const sortedVideos = [...filePaths].sort((a, b) =>
      naturalCompare(path.basename(a), path.basename(b)),
    );

    for (let index = 0; index < sortedVideos.length; index += 1) {
      const videoPath = sortedVideos[index];
      state.currentItem = path.basename(videoPath);
      await processVideo({
        playlist,
        filePath: videoPath,
        sortOrder: index,
        seenVideoPaths,
      });
      state.processedFiles += 1;
    }
  }

  for (const [ownerDir, docPaths] of docsByOwner) {
    const playlist = playlistsByDir.get(ownerDir);
    if (!playlist) {
      continue;
    }
    const sortedDocs = [...docPaths].sort((a, b) =>
      naturalCompare(path.basename(a), path.basename(b)),
    );
    for (const docPath of sortedDocs) {
      state.currentItem = path.basename(docPath);
      await processDocument({
        playlist,
        filePath: docPath,
        seenDocPaths,
      });
      state.processedFiles += 1;
    }
  }

  // Missing-file sweeps run only while the root is online.
  const existingVideos = await prisma.video.findMany({
    where: { playlist: { rootFolderId: root.id } },
    select: { id: true, filePath: true, isMissing: true },
  });
  for (const video of existingVideos) {
    if (!seenVideoPaths.has(path.resolve(video.filePath)) && !video.isMissing) {
      await prisma.video.update({
        where: { id: video.id },
        data: { isMissing: true },
      });
    }
  }

  const existingDocs = await prisma.studyDocument.findMany({
    where: { playlist: { rootFolderId: root.id } },
    select: { id: true, filePath: true, isMissing: true },
  });
  for (const doc of existingDocs) {
    if (!seenDocPaths.has(path.resolve(doc.filePath)) && !doc.isMissing) {
      await prisma.studyDocument.update({
        where: { id: doc.id },
        data: { isMissing: true },
      });
    }
  }

  const existingPlaylists = await prisma.playlist.findMany({
    where: { rootFolderId: root.id },
    select: { id: true, folderPath: true, isOnline: true },
  });
  for (const playlist of existingPlaylists) {
    if (!scannedPlaylistDirs.has(path.resolve(playlist.folderPath)) && playlist.isOnline) {
      await prisma.playlist.update({
        where: { id: playlist.id },
        data: { isOnline: false },
      });
    }
  }

  await sortCourseTopicsForRoot(root.id);

  await prisma.rootFolder.update({
    where: { id: root.id },
    data: { lastScannedAt: new Date() },
  });
}
