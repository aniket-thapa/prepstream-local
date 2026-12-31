import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const historyRouter = Router();

const historyQuerySchema = z.object({
  limit: z.preprocess((value) => {
    if (value === undefined || value === null || value === '') return 20;
    return typeof value === 'string' ? Number(value) : value;
  }, z.number().int().min(1).max(100)),
  cursor: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().optional(),
  ),
  search: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().max(200).optional(),
  ),
  subject: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().max(120).optional(),
  ),
});

const idParamsSchema = z.object({
  id: z.string().trim().min(1, 'History id is required'),
});

historyRouter.get('/history', async (req, res) => {
  const parsed = historyQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid history query',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const { limit, cursor, search, subject } = parsed.data;
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const filters: Prisma.WatchHistoryWhereInput[] = [
    { profileId: profile.id },
    { playlist: { is: { rootFolder: { is: { isRemoved: false } } } } },
  ];
  if (subject) {
    filters.push({ playlist: { is: { subject } } });
  }
  if (search) {
    filters.push({
      OR: [
        { video: { is: { title: { contains: search } } } },
        { video: { is: { fileName: { contains: search } } } },
        { playlist: { is: { title: { contains: search } } } },
        { playlist: { is: { teacher: { contains: search } } } },
        { playlist: { is: { subject: { contains: search } } } },
        { playlist: { is: { examTag: { contains: search } } } },
      ],
    });
  }

  let cursorRow = null;
  if (cursor) {
    cursorRow = await prisma.watchHistory.findFirst({
      where: { id: cursor, profileId: profile.id },
      select: { id: true },
    });
    if (!cursorRow) {
      res.status(400).json({ error: 'Invalid history cursor' });
      return;
    }
  }

  const rows = await prisma.watchHistory.findMany({
    where: { AND: filters },
    orderBy: [{ watchedAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursorRow ? { cursor: { id: cursorRow.id }, skip: 1 } : {}),
    include: {
      video: {
        select: {
          id: true,
          playlistId: true,
          title: true,
          fileName: true,
          durationSec: true,
          thumbnailPath: true,
          isBrowserCompatible: true,
          isMissing: true,
        },
      },
      playlist: {
        select: {
          id: true,
          title: true,
          examTag: true,
          subject: true,
          teacher: true,
          isOnline: true,
        },
      },
    },
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  const progressRows = await prisma.videoProgress.findMany({
    where: {
      profileId: profile.id,
      videoId: { in: page.map((row) => row.videoId) },
    },
  });
  const progressByVideo = new Map(progressRows.map((row) => [row.videoId, row]));

  const items = page.map((row) => {
    const progress = progressByVideo.get(row.videoId);
    const duration = row.video.durationSec;
    const position = progress?.lastPositionSec ?? row.positionSec;
    const percent =
      duration > 0 ? Math.min(100, Math.round((position / duration) * 100)) : 0;
    return {
      id: row.id,
      videoId: row.videoId,
      playlistId: row.playlistId,
      positionSec: row.positionSec,
      watchedDeltaSec: row.watchedDeltaSec,
      watchedAt: row.watchedAt.toISOString(),
      isCompleted: progress?.isCompleted ?? false,
      progressPercent: percent,
      video: {
        id: row.video.id,
        playlistId: row.video.playlistId,
        title: row.video.title,
        fileName: row.video.fileName,
        durationSec: row.video.durationSec,
        thumbnailPath: row.video.thumbnailPath,
        isBrowserCompatible: row.video.isBrowserCompatible,
        isMissing: row.video.isMissing,
      },
      playlist: {
        id: row.playlist.id,
        title: row.playlist.title,
        examTag: row.playlist.examTag,
        subject: row.playlist.subject,
        teacher: row.playlist.teacher,
        isOnline: row.playlist.isOnline,
      },
    };
  });

  res.json({
    items,
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
    hasMore,
    limit,
  });
});

historyRouter.delete('/history', async (req, res) => {
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const result = await prisma.watchHistory.deleteMany({
    where: { profileId: profile.id },
  });
  res.json({ success: true, deleted: result.count });
});

historyRouter.delete('/history/:id', async (req, res) => {
  const parsed = idParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid history id' });
    return;
  }
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const row = await prisma.watchHistory.findFirst({
    where: { id: parsed.data.id, profileId: profile.id },
    select: { id: true },
  });
  if (!row) {
    throw new HttpError(404, 'History entry not found');
  }
  await prisma.watchHistory.delete({ where: { id: row.id } });
  res.json({ success: true, id: row.id });
});
