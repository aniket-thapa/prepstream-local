import { Router } from 'express';
import { Prisma, type VideoProgress } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { naturalCompare } from '../utils/naturalSort.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const playlistRouter = Router();

const listQuerySchema = z.object({
  examTag: z.string().trim().optional(),
  subject: z.string().trim().optional(),
  teacher: z.string().trim().optional(),
  sourceType: z.enum(['LOCAL', 'GDRIVE']).optional(),
  source: z.enum(['LOCAL', 'GDRIVE']).optional(),
  search: z.string().trim().optional(),
  sort: z.enum(['recent', 'title', 'progress', 'remaining', 'videos']).optional(),
});

const playlistIdSchema = z.object({
  id: z.string().trim().min(1, 'Playlist id is required'),
});

const updatePlaylistSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty').max(200).optional(),
    examTag: z.string().trim().min(1, 'Exam tag cannot be empty').max(80).optional(),
    subject: z.string().trim().min(1, 'Subject cannot be empty').max(80).optional(),
    teacher: z.string().trim().min(1, 'Teacher cannot be empty').max(120).optional(),
    preferredSpeed: z
      .number()
      .min(0.25, 'Speed must be at least 0.25x')
      .max(4, 'Speed cannot exceed 4x')
      .optional(),
    isPinned: z.boolean().optional(),
    silenceThresholdDb: z
      .number()
      .finite()
      .min(-55, 'silenceThresholdDb must be at least -55')
      .max(-15, 'silenceThresholdDb cannot exceed -15')
      .nullable()
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

export const playlistListInclude = {
  rootFolder: {
    select: {
      id: true,
      name: true,
      isOnline: true,
      isRemoved: true,
      folderMode: true,
      driveFolderId: true,
    },
  },
  videos: {
    select: {
      id: true,
      durationSec: true,
      isMissing: true,
      thumbnailPath: true,
      fileName: true,
    },
  },
  _count: { select: { documents: true } },
} satisfies Prisma.PlaylistInclude;

export type PlaylistListRow = Prisma.PlaylistGetPayload<{
  include: typeof playlistListInclude;
}>;

export interface PlaylistSummaryDto {
  id: string;
  rootFolderId: string;
  rootFolderName: string;
  sourceType: string;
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

function buildSummary(
  playlist: PlaylistListRow,
  progressByVideoId: Map<string, VideoProgress>,
): PlaylistSummaryDto {
  let completedCount = 0;
  let remainingSec = 0;
  let totalDurationSec = 0;

  for (const video of playlist.videos) {
    const duration = Math.max(0, video.durationSec);
    totalDurationSec += duration;
    const progress = progressByVideoId.get(video.id);
    if (progress?.isCompleted) {
      completedCount += 1;
      continue;
    }
    const lastPosition = Math.min(Math.max(0, progress?.lastPositionSec ?? 0), duration);
    remainingSec += Math.max(0, duration - lastPosition);
  }

  const videoCount = playlist.videos.length;
  const totalDurationRounded = Math.round(totalDurationSec);
  const remainingRounded = Math.round(remainingSec);
  const safeSpeed = playlist.preferredSpeed > 0 ? playlist.preferredSpeed : 1;
  const thumbnailVideo =
    playlist.videos.find((video) => !video.isMissing && video.thumbnailPath) ??
    playlist.videos.find((video) => video.thumbnailPath) ??
    playlist.videos[0];

  return {
    id: playlist.id,
    rootFolderId: playlist.rootFolderId,
    rootFolderName: playlist.rootFolder.name,
    sourceType: playlist.sourceType,
    title: playlist.title,
    folderPath: playlist.folderPath,
    examTag: playlist.examTag,
    subject: playlist.subject,
    teacher: playlist.teacher,
    preferredSpeed: playlist.preferredSpeed,
    isPinned: playlist.isPinned,
    silenceThresholdDb: playlist.silenceThresholdDb,
    courseKey: playlist.courseKey,
    courseTitle: playlist.courseTitle,
    relativePath: playlist.relativePath,
    sortOrder: playlist.sortOrder,
    isOnline: playlist.isOnline && playlist.rootFolder.isOnline,
    lastOpenedAt: playlist.lastOpenedAt ? playlist.lastOpenedAt.toISOString() : null,
    createdAt: playlist.createdAt.toISOString(),
    updatedAt: playlist.updatedAt.toISOString(),
    videoCount,
    completedCount,
    progressPercent:
      videoCount > 0 ? Math.round((completedCount / videoCount) * 100) : 0,
    totalDurationSec: totalDurationRounded,
    remainingSec: remainingRounded,
    remainingAtSpeedSec: Math.round(remainingSec / safeSpeed),
    remainingAt2xSec: Math.round(remainingSec / 2),
    documentCount: playlist._count.documents,
    thumbnailVideoId: thumbnailVideo?.id ?? null,
  };
}

export async function fetchSummaries(
  where: Prisma.PlaylistWhereInput,
  profileId: string | null,
) {
  const playlists = await prisma.playlist.findMany({
    where: { AND: [where, { rootFolder: { isRemoved: false } }] },
    include: playlistListInclude,
  });

  const videoIds = playlists.flatMap((playlist) => playlist.videos.map((video) => video.id));
  const progressRows = profileId && videoIds.length > 0
    ? await prisma.videoProgress.findMany({
        where: { profileId, videoId: { in: videoIds } },
      })
    : [];
  const progressByVideoId = new Map(progressRows.map((row) => [row.videoId, row]));

  return playlists.map((playlist) => buildSummary(playlist, progressByVideoId));
}

export function sortSummaries(
  list: PlaylistSummaryDto[],
  sort: string,
): PlaylistSummaryDto[] {
  const sorted = [...list];
  switch (sort) {
    case 'title':
      sorted.sort((a, b) => naturalCompare(a.title, b.title));
      break;
    case 'progress':
      sorted.sort(
        (a, b) => b.progressPercent - a.progressPercent || naturalCompare(a.title, b.title),
      );
      break;
    case 'remaining':
      sorted.sort((a, b) => a.remainingSec - b.remainingSec || naturalCompare(a.title, b.title));
      break;
    case 'videos':
      sorted.sort((a, b) => b.videoCount - a.videoCount || naturalCompare(a.title, b.title));
      break;
    case 'recent':
    default:
      sorted.sort((a, b) => {
        const aTime = a.lastOpenedAt ?? a.updatedAt;
        const bTime = b.lastOpenedAt ?? b.updatedAt;
        return bTime.localeCompare(aTime) || naturalCompare(a.title, b.title);
      });
      break;
  }
  return sorted;
}

playlistRouter.get('/playlists', async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid playlist query',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const { examTag, subject, teacher, source, search, sort } = parsed.data;
  const sourceType = parsed.data.sourceType ?? source;
  const andFilters: Prisma.PlaylistWhereInput[] = [];

  if (examTag) {
    andFilters.push({ examTag });
  }
  if (subject) {
    andFilters.push({ subject });
  }
  if (teacher) {
    andFilters.push({ teacher });
  }
  if (sourceType) {
    andFilters.push({ sourceType });
  }
  if (search) {
    andFilters.push({
      OR: [
        { title: { contains: search } },
        { subject: { contains: search } },
        { teacher: { contains: search } },
        { examTag: { contains: search } },
      ],
    });
  }

  const where: Prisma.PlaylistWhereInput =
    andFilters.length > 0 ? { AND: andFilters } : {};
  const profile = await resolveActiveProfile(req);
  const summaries = await fetchSummaries(where, profile?.id ?? null);

  res.json(sortSummaries(summaries, sort ?? 'recent'));
});

export async function buildPlaylistDetailPayload(
  playlist: PlaylistListRow,
  profileId: string | null,
) {
  const videoIds = playlist.videos.map((video) => video.id);

  const [progressRows, noteCounts, fullVideos, documents] = await Promise.all([
    profileId && videoIds.length > 0
      ? prisma.videoProgress.findMany({
          where: { profileId, videoId: { in: videoIds } },
        })
      : Promise.resolve([]),
    profileId && videoIds.length > 0
      ? prisma.bookmarkNote.groupBy({
          by: ['videoId'],
          where: { profileId, videoId: { in: videoIds } },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    prisma.video.findMany({ where: { playlistId: playlist.id } }),
    prisma.studyDocument.findMany({ where: { playlistId: playlist.id } }),
  ]);

  const progressByVideoId = new Map(progressRows.map((row) => [row.videoId, row]));
  const noteCountByVideoId = new Map(
    noteCounts.map((row) => [row.videoId, row._count._all]),
  );
  const summary = buildSummary(playlist, progressByVideoId);

  const sortedVideos = [...fullVideos].sort(
    (a, b) => naturalCompare(a.fileName, b.fileName) || a.sortOrder - b.sortOrder,
  );
  const sortedDocuments = [...documents].sort((a, b) => naturalCompare(a.fileName, b.fileName));

  return {
    ...summary,
    videos: sortedVideos.map((video) => {
      const progress = progressByVideoId.get(video.id);
      return {
        id: video.id,
        playlistId: video.playlistId,
        sourceType: video.sourceType,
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
        noteCount: noteCountByVideoId.get(video.id) ?? 0,
      };
    }),
    documents: sortedDocuments.map((doc) => ({
      id: doc.id,
      playlistId: doc.playlistId,
      sourceType: doc.sourceType,
      title: doc.title,
      fileName: doc.fileName,
      fileSizeBytes: Number(doc.fileSizeBytes),
      fileType: doc.fileType,
      isMissing: doc.isMissing,
      createdAt: doc.createdAt.toISOString(),
    })),
  };
}

export type PlaylistDetailPayload = Awaited<ReturnType<typeof buildPlaylistDetailPayload>>;

playlistRouter.get('/playlists/:id', async (req, res) => {
  const parsedId = playlistIdSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({
      error: 'Invalid playlist id',
      details: parsedId.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const playlist = await prisma.playlist.findUnique({
    where: { id: parsedId.data.id },
    include: playlistListInclude,
  });
  if (!playlist || playlist.rootFolder.isRemoved) {
    throw new HttpError(404, 'Playlist not found');
  }

  const profile = await resolveActiveProfile(req);

  const openedAt = new Date();
  await prisma.playlist
    .update({
      where: { id: playlist.id },
      data: { lastOpenedAt: openedAt },
    })
    .catch(() => undefined);
  playlist.lastOpenedAt = openedAt;

  if (profile) {
    await prisma.appState
      .upsert({
        where: { profileId: profile.id },
        update: { lastOpenedPlaylistId: playlist.id },
        create: { profileId: profile.id, lastOpenedPlaylistId: playlist.id },
      })
      .catch(() => undefined);
  }

  res.json(await buildPlaylistDetailPayload(playlist, profile?.id ?? null));
});

playlistRouter.patch('/playlists/:id', async (req, res) => {
  const parsedId = playlistIdSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({
      error: 'Invalid playlist id',
      details: parsedId.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const parsed = updatePlaylistSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid playlist update',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const existing = await prisma.playlist.findUnique({
    where: { id: parsedId.data.id },
    select: { id: true, rootFolder: { select: { isRemoved: true } } },
  });
  if (!existing || existing.rootFolder.isRemoved) {
    throw new HttpError(404, 'Playlist not found');
  }

  await prisma.playlist.update({
    where: { id: existing.id },
    data: {
      ...parsed.data,
      ...(parsed.data.title !== undefined ? { titleOverridden: true } : {}),
    },
  });

  const profile = await resolveActiveProfile(req);
  const summaries = await fetchSummaries({ id: existing.id }, profile?.id ?? null);
  const updated = summaries[0];
  if (!updated) {
    throw new HttpError(404, 'Playlist not found');
  }
  res.json(updated);
});
