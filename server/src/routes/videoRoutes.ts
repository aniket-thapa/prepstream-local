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
      where: { playlistId: video.playlistId, isMissing: false },
      select: { id: true, title: true, fileName: true, sortOrder: true },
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

  const courseKey = video.playlist.courseKey || '';
  const topicRows = await prisma.playlist.findMany({
    where: courseKey
      ? { courseKey, rootFolder: { isRemoved: false } }
      : { id: video.playlistId },
    select: {
      id: true,
      title: true,
      courseKey: true,
      courseTitle: true,
      relativePath: true,
      sortOrder: true,
      sourceType: true,
      videos: {
        where: { isMissing: false },
        select: {
          id: true,
          title: true,
          fileName: true,
          sortOrder: true,
        },
      },
    },
  });
  const sortedTopics = [...topicRows].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      naturalCompare(a.relativePath, b.relativePath) ||
      naturalCompare(a.title, b.title) ||
      a.id.localeCompare(b.id),
  );
  const sortedTopicVideos = sortedTopics.map((topic) => ({
    topic,
    videos: [...topic.videos].sort(
      (a, b) => naturalCompare(a.fileName, b.fileName) || a.sortOrder - b.sortOrder,
    ),
  }));
  const courseVideoIds = sortedTopicVideos.flatMap((entry) =>
    entry.videos.map((item) => item.id),
  );
  const courseProgressRows =
    profile && courseVideoIds.length > 0
      ? await prisma.videoProgress.findMany({
          where: { profileId: profile.id, videoId: { in: courseVideoIds } },
        })
      : [];
  const courseProgressByVideoId = new Map(
    courseProgressRows.map((row) => [row.videoId, row]),
  );

  const courseTopics = sortedTopicVideos.map(({ topic, videos: topicVideos }) => {
    let completedCount = 0;
    let resumeVideoId: string | null = null;
    let resumeUpdatedAt = '';
    for (const item of topicVideos) {
      const itemProgress = courseProgressByVideoId.get(item.id);
      if (!itemProgress) {
        continue;
      }
      if (itemProgress.isCompleted) {
        completedCount += 1;
      }
      const updatedAt = itemProgress.updatedAt.toISOString();
      if (itemProgress.lastPositionSec > 0 && updatedAt > resumeUpdatedAt) {
        resumeUpdatedAt = updatedAt;
        resumeVideoId = item.id;
      }
    }
    const firstVideoId = topicVideos[0]?.id ?? null;
    return {
      id: topic.id,
      title: topic.title,
      relativePath: topic.relativePath,
      courseKey: topic.courseKey,
      courseTitle: topic.courseTitle,
      sortOrder: topic.sortOrder,
      sourceType: topic.sourceType,
      videoCount: topicVideos.length,
      completedCount,
      firstVideoId,
      resumeVideoId: resumeVideoId ?? firstVideoId,
      isCurrent: topic.id === video.playlistId,
    };
  });

  const flatCourseVideos = sortedTopicVideos.flatMap(({ topic, videos: topicVideos }) =>
    topicVideos.map((item) => ({
      id: item.id,
      title: item.title,
      topicId: topic.id,
      topicTitle: topic.title,
    })),
  );
  const flatIndex = flatCourseVideos.findIndex((item) => item.id === video.id);
  const nextCourseEntry = flatIndex >= 0 ? flatCourseVideos[flatIndex + 1] ?? null : null;
  const prevCourseEntry = flatIndex > 0 ? flatCourseVideos[flatIndex - 1] ?? null : null;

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
      courseKey: video.playlist.courseKey,
      courseTitle: video.playlist.courseTitle,
      relativePath: video.playlist.relativePath,
      sortOrder: video.playlist.sortOrder,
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
    courseKey,
    courseTitle: video.playlist.courseTitle || video.playlist.title,
    courseTopics,
    nextCourseVideoId: nextCourseEntry?.id ?? null,
    prevCourseVideoId: prevCourseEntry?.id ?? null,
    nextCourseVideo: nextCourseEntry
      ? {
          id: nextCourseEntry.id,
          title: nextCourseEntry.title,
          topicTitle: nextCourseEntry.topicTitle,
        }
      : null,
    prevCourseVideo: prevCourseEntry
      ? {
          id: prevCourseEntry.id,
          title: prevCourseEntry.title,
          topicTitle: prevCourseEntry.topicTitle,
        }
      : null,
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
