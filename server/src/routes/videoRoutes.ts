import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { getMediaAvailability } from '../services/mediaService.js';
import {
  getOptimizationState,
  startOptimization,
} from '../services/optimizeService.js';
import { naturalCompare } from '../utils/naturalSort.js';
import { HttpError } from '../utils/httpError.js';
import { assertPathWithinRegisteredRoots } from '../utils/pathSafety.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const videoRouter = Router();

const idParamsSchema = z.object({
  id: z.string().trim().min(1, 'Video id is required'),
});

videoRouter.get('/videos/:id', async (req, res) => {
  const parsed = idParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid video id' });
    return;
  }

  const video = await prisma.video.findUnique({
    where: { id: parsed.data.id },
    include: {
      playlist: {
        include: {
          rootFolder: true,
          _count: { select: { videos: true, documents: true } },
        },
      },
    },
  });
  if (!video || video.playlist.rootFolder.isRemoved) {
    throw new HttpError(404, 'Video not found');
  }

  const profile = await resolveActiveProfile(req);

  await Promise.all([
    prisma.playlist
      .update({
        where: { id: video.playlistId },
        data: { lastOpenedAt: new Date() },
      })
      .catch(() => undefined),
    profile
      ? prisma.appState
          .upsert({
            where: { profileId: profile.id },
            update: {
              lastOpenedPlaylistId: video.playlistId,
              lastPlayedVideoId: video.id,
            },
            create: {
              profileId: profile.id,
              lastOpenedPlaylistId: video.playlistId,
              lastPlayedVideoId: video.id,
            },
          })
          .catch(() => undefined)
      : Promise.resolve(),
  ]);

  const [playlistVideos, progress, notes, documents] = await Promise.all([
    prisma.video.findMany({
      where: { playlistId: video.playlistId },
      select: { id: true, fileName: true, sortOrder: true },
    }),
    profile
      ? prisma.videoProgress.findUnique({
          where: { profileId_videoId: { profileId: profile.id, videoId: video.id } },
        })
      : Promise.resolve(null),
    profile
      ? prisma.bookmarkNote.findMany({
          where: { profileId: profile.id, videoId: video.id },
          orderBy: [{ timestampSec: 'asc' }, { createdAt: 'asc' }],
        })
      : Promise.resolve([]),
    prisma.studyDocument.findMany({
      where: { playlistId: video.playlistId },
    }),
  ]);

  const sortedVideos = [...playlistVideos].sort(
    (a, b) => naturalCompare(a.fileName, b.fileName) || a.sortOrder - b.sortOrder,
  );
  const currentIndex = sortedVideos.findIndex((item) => item.id === video.id);
  const prevVideoId = currentIndex > 0 ? sortedVideos[currentIndex - 1]?.id ?? null : null;
  const nextVideoId =
    currentIndex >= 0 && currentIndex < sortedVideos.length - 1
      ? sortedVideos[currentIndex + 1]?.id ?? null
      : null;

  const sortedDocuments = [...documents].sort((a, b) =>
    naturalCompare(a.fileName, b.fileName),
  );
  const optimization = getOptimizationState(video);

  res.json({
    id: video.id,
    playlistId: video.playlistId,
    sourceType: video.sourceType,
    driveFileId: video.driveFileId,
    title: video.title,
    fileName: video.fileName,
    fileSizeBytes: Number(video.fileSizeBytes),
    durationSec: video.durationSec,
    width: video.width,
    height: video.height,
    videoCodec: video.videoCodec,
    audioCodec: video.audioCodec,
    containerFormat: video.containerFormat,
    isBrowserCompatible: video.isBrowserCompatible,
    hasOptimizedCopy: optimization.hasOptimizedCopy,
    optimizationStatus: optimization.status,
    optimizationError: optimization.error,
    thumbnailPath: video.thumbnailPath,
    sortOrder: video.sortOrder,
    isMissing: video.isMissing,
    createdAt: video.createdAt.toISOString(),
    updatedAt: video.updatedAt.toISOString(),
    progress: progress
      ? {
          lastPositionSec: progress.lastPositionSec,
          maxWatchedSec: progress.maxWatchedSec,
          isCompleted: progress.isCompleted,
          completedAt: progress.completedAt ? progress.completedAt.toISOString() : null,
          updatedAt: progress.updatedAt.toISOString(),
        }
      : null,
    noteCount: notes.length,
    notes: notes.map((note) => ({
      id: note.id,
      videoId: note.videoId,
      timestampSec: note.timestampSec,
      title: note.title,
      content: note.content,
      tag: note.tag,
      createdAt: note.createdAt.toISOString(),
      updatedAt: note.updatedAt.toISOString(),
    })),
    playlist: {
      id: video.playlist.id,
      rootFolderId: video.playlist.rootFolderId,
      rootFolderName: video.playlist.rootFolder.name,
      sourceType: video.playlist.sourceType,
      title: video.playlist.title,
      folderPath: video.playlist.folderPath,
      examTag: video.playlist.examTag,
      subject: video.playlist.subject,
      teacher: video.playlist.teacher,
      preferredSpeed: video.playlist.preferredSpeed,
      isPinned: video.playlist.isPinned,
      silenceThresholdDb: video.playlist.silenceThresholdDb,
      isOnline: video.playlist.isOnline && video.playlist.rootFolder.isOnline,
      videoCount: video.playlist._count.videos,
      documentCount: video.playlist._count.documents,
    },
    documents: sortedDocuments.map((doc) => ({
      id: doc.id,
      playlistId: doc.playlistId,
      title: doc.title,
      fileName: doc.fileName,
      fileSizeBytes: Number(doc.fileSizeBytes),
      fileType: doc.fileType,
      isMissing: doc.isMissing,
      createdAt: doc.createdAt.toISOString(),
    })),
    nextVideoId,
    prevVideoId,
  });
});

videoRouter.post('/videos/:id/optimize', async (req, res) => {
  const parsed = idParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid video id' });
    return;
  }

  const video = await prisma.video.findUnique({
    where: { id: parsed.data.id },
    include: { playlist: { select: { rootFolder: { select: { isRemoved: true } } } } },
  });
  if (!video || video.playlist.rootFolder.isRemoved) {
    throw new HttpError(404, 'Video not found');
  }

  if (video.sourceType === 'GDRIVE') {
    throw new HttpError(400, 'Local MP4 optimization is only available for local disk files');
  }

  await assertPathWithinRegisteredRoots(video.filePath);

  if (!fs.existsSync(video.filePath)) {
    throw new HttpError(404, 'Video file is missing on disk');
  }

  const availability = getMediaAvailability();
  if (!availability.ffmpeg) {
    throw new HttpError(503, 'ffmpeg is not available on this system');
  }

  const existing = getOptimizationState(video);
  if (existing.status === 'done') {
    res.status(200).json({
      videoId: video.id,
      status: 'done',
      started: false,
      optimization: existing,
    });
    return;
  }

  const result = startOptimization(video);
  if (result.status === 'error') {
    throw new HttpError(503, result.error ?? 'Unable to start optimization');
  }

  res.status(202).json({
    videoId: video.id,
    status: result.status,
    started: result.started,
    optimization: getOptimizationState(video),
  });
});
