import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { serializeProgress } from '../services/progressService.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const customPlaylistRouter = Router();

const idParamsSchema = z.object({
  id: z.string().trim().min(1, 'Playlist id is required'),
});

const addItemParamsSchema = z.object({
  id: z.string().trim().min(1, 'Playlist id is required'),
  videoId: z.string().trim().min(1, 'Video id is required'),
});

const createPlaylistSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().max(2000).optional().default(''),
});

const updatePlaylistSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty').max(200).optional(),
    description: z.string().max(2000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

const addItemSchema = z.object({
  videoId: z.string().trim().min(1, 'videoId is required'),
});

const reorderSchema = z.object({
  videoIds: z.array(z.string().trim().min(1)).max(5000),
});

const playlistInclude = {
  items: {
    orderBy: { sortOrder: 'asc' },
    include: {
      video: {
        include: {
          playlist: {
            select: {
              id: true,
              title: true,
              examTag: true,
              subject: true,
              teacher: true,
              rootFolder: { select: { isRemoved: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.CustomPlaylistInclude;

type CustomPlaylistRow = Prisma.CustomPlaylistGetPayload<{
  include: typeof playlistInclude;
}>;

async function ensureWatchLater(profileId: string) {
  const existing = await prisma.customPlaylist.findFirst({
    where: { profileId, isSystem: true },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) {
    return existing;
  }
  return prisma.customPlaylist.create({
    data: {
      profileId,
      title: 'Watch Later',
      description: 'Saved lectures to watch next.',
      isSystem: true,
    },
  });
}

function buildCustomPlaylistDto(
  playlist: CustomPlaylistRow,
  progressByVideoId: Map<
    string,
    {
      lastPositionSec: number;
      maxWatchedSec: number;
      isCompleted: boolean;
      completedAt: Date | null;
      updatedAt: Date;
    }
  >,
) {
  let totalDurationSec = 0;
  let completedCount = 0;
  const visibleItems = playlist.items.filter(
    (item) => !item.video.playlist.rootFolder.isRemoved,
  );
  const items = visibleItems.map((item) => {
    const video = item.video;
    const progress = progressByVideoId.get(video.id);
    totalDurationSec += Math.max(0, video.durationSec);
    if (progress?.isCompleted) {
      completedCount += 1;
    }
    return {
      id: item.id,
      customPlaylistId: item.customPlaylistId,
      videoId: item.videoId,
      sortOrder: item.sortOrder,
      addedAt: item.addedAt.toISOString(),
      video: {
        id: video.id,
        playlistId: video.playlistId,
        title: video.title,
        fileName: video.fileName,
        durationSec: video.durationSec,
        thumbnailPath: video.thumbnailPath,
        isBrowserCompatible: video.isBrowserCompatible,
        isMissing: video.isMissing,
        playlistTitle: video.playlist.title,
        examTag: video.playlist.examTag,
        subject: video.playlist.subject,
        teacher: video.playlist.teacher,
        progress: progress ? serializeProgress(progress) : null,
      },
    };
  });

  return {
    id: playlist.id,
    title: playlist.title,
    description: playlist.description,
    isSystem: playlist.isSystem,
    itemCount: items.length,
    completedCount,
    totalDurationSec: Math.round(totalDurationSec),
    createdAt: playlist.createdAt.toISOString(),
    updatedAt: playlist.updatedAt.toISOString(),
    items,
  };
}

async function getCustomPlaylistDto(playlistId: string, profileId: string) {
  const playlist = await prisma.customPlaylist.findFirst({
    where: { id: playlistId, profileId },
    include: playlistInclude,
  });
  if (!playlist) {
    throw new HttpError(404, 'Custom playlist not found');
  }
  const videoIds = playlist.items.map((item) => item.videoId);
  const progressRows =
    videoIds.length > 0
      ? await prisma.videoProgress.findMany({
          where: { profileId, videoId: { in: videoIds } },
        })
      : [];
  const progressByVideoId = new Map(progressRows.map((row) => [row.videoId, row]));
  return buildCustomPlaylistDto(playlist, progressByVideoId);
}

customPlaylistRouter.get('/custom-playlists', async (req, res) => {
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  await ensureWatchLater(profile.id);

  const playlists = await prisma.customPlaylist.findMany({
    where: { profileId: profile.id },
    orderBy: [{ isSystem: 'desc' }, { updatedAt: 'desc' }],
    include: playlistInclude,
  });

  const videoIds = playlists.flatMap((playlist) =>
    playlist.items.map((item) => item.videoId),
  );
  const progressRows =
    videoIds.length > 0
      ? await prisma.videoProgress.findMany({
          where: { profileId: profile.id, videoId: { in: videoIds } },
        })
      : [];
  const progressByVideoId = new Map(progressRows.map((row) => [row.videoId, row]));

  res.json(playlists.map((playlist) => buildCustomPlaylistDto(playlist, progressByVideoId)));
});

customPlaylistRouter.post('/custom-playlists', async (req, res) => {
  const parsed = createPlaylistSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid custom playlist payload',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const created = await prisma.customPlaylist.create({
    data: {
      profileId: profile.id,
      title: parsed.data.title,
      description: parsed.data.description,
    },
  });
  const dto = await getCustomPlaylistDto(created.id, profile.id);
  res.status(201).json(dto);
});

customPlaylistRouter.patch('/custom-playlists/:id', async (req, res) => {
  const parsedId = idParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid custom playlist id' });
    return;
  }
  const parsed = updatePlaylistSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid custom playlist update',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const existing = await prisma.customPlaylist.findFirst({
    where: { id: parsedId.data.id, profileId: profile.id },
    select: { id: true },
  });
  if (!existing) {
    throw new HttpError(404, 'Custom playlist not found');
  }
  await prisma.customPlaylist.update({
    where: { id: existing.id },
    data: parsed.data,
  });
  res.json(await getCustomPlaylistDto(existing.id, profile.id));
});

customPlaylistRouter.delete('/custom-playlists/:id', async (req, res) => {
  const parsedId = idParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid custom playlist id' });
    return;
  }
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const existing = await prisma.customPlaylist.findFirst({
    where: { id: parsedId.data.id, profileId: profile.id },
    select: { id: true, isSystem: true },
  });
  if (!existing) {
    throw new HttpError(404, 'Custom playlist not found');
  }
  if (existing.isSystem) {
    throw new HttpError(400, 'Built-in Watch Later cannot be deleted');
  }
  await prisma.customPlaylist.delete({ where: { id: existing.id } });
  res.json({ success: true, id: existing.id });
});

customPlaylistRouter.post('/custom-playlists/:id/items', async (req, res) => {
  const parsedId = idParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid custom playlist id' });
    return;
  }
  const parsed = addItemSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid playlist item payload',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const playlist = await prisma.customPlaylist.findFirst({
    where: { id: parsedId.data.id, profileId: profile.id },
    select: { id: true },
  });
  if (!playlist) {
    throw new HttpError(404, 'Custom playlist not found');
  }
  const video = await prisma.video.findUnique({
    where: { id: parsed.data.videoId },
    select: {
      id: true,
      playlist: { select: { rootFolder: { select: { isRemoved: true } } } },
    },
  });
  if (!video || video.playlist.rootFolder.isRemoved) {
    throw new HttpError(404, 'Video not found');
  }

  const existingItem = await prisma.customPlaylistItem.findUnique({
    where: {
      customPlaylistId_videoId: {
        customPlaylistId: playlist.id,
        videoId: video.id,
      },
    },
  });
  if (existingItem) {
    res.json({ added: false, itemId: existingItem.id, playlistId: playlist.id });
    return;
  }

  const aggregate = await prisma.customPlaylistItem.aggregate({
    where: { customPlaylistId: playlist.id },
    _max: { sortOrder: true },
  });
  const nextOrder = (aggregate._max.sortOrder ?? -1) + 1;
  const item = await prisma.customPlaylistItem.create({
    data: {
      customPlaylistId: playlist.id,
      videoId: video.id,
      sortOrder: nextOrder,
    },
  });
  await prisma.customPlaylist.update({
    where: { id: playlist.id },
    data: { updatedAt: new Date() },
  });
  res.status(201).json({
    added: true,
    itemId: item.id,
    videoId: item.videoId,
    playlistId: playlist.id,
    sortOrder: item.sortOrder,
  });
});

customPlaylistRouter.patch('/custom-playlists/:id/reorder', async (req, res) => {
  const parsedId = idParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid custom playlist id' });
    return;
  }
  const parsed = reorderSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid reorder payload',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const playlist = await prisma.customPlaylist.findFirst({
    where: { id: parsedId.data.id, profileId: profile.id },
    include: {
      items: {
        select: {
          id: true,
          videoId: true,
          video: {
            select: { playlist: { select: { rootFolder: { select: { isRemoved: true } } } } },
          },
        },
      },
    },
  });
  if (!playlist) {
    throw new HttpError(404, 'Custom playlist not found');
  }
  const visibleItems = playlist.items.filter(
    (item) => !item.video.playlist.rootFolder.isRemoved,
  );
  const existingVideoIds = new Set(visibleItems.map((item) => item.videoId));
  const incoming = parsed.data.videoIds;
  const uniqueIncoming = new Set(incoming);
  if (
    incoming.length !== visibleItems.length ||
    uniqueIncoming.size !== incoming.length ||
    incoming.some((videoId) => !existingVideoIds.has(videoId))
  ) {
    res.status(400).json({
      error: 'videoIds must contain every item in the playlist exactly once',
    });
    return;
  }

  await prisma.$transaction(
    incoming.map((videoId, index) =>
      prisma.customPlaylistItem.update({
        where: {
          customPlaylistId_videoId: {
            customPlaylistId: playlist.id,
            videoId,
          },
        },
        data: { sortOrder: index },
      }),
    ),
  );
  await prisma.customPlaylist.update({
    where: { id: playlist.id },
    data: { updatedAt: new Date() },
  });

  res.json(await getCustomPlaylistDto(playlist.id, profile.id));
});

customPlaylistRouter.delete('/custom-playlists/:id/items/:videoId', async (req, res) => {
  const parsed = addItemParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid playlist item params' });
    return;
  }
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const playlist = await prisma.customPlaylist.findFirst({
    where: { id: parsed.data.id, profileId: profile.id },
    select: { id: true },
  });
  if (!playlist) {
    throw new HttpError(404, 'Custom playlist not found');
  }
  const deleted = await prisma.customPlaylistItem.deleteMany({
    where: {
      customPlaylistId: playlist.id,
      videoId: parsed.data.videoId,
    },
  });
  if (deleted.count === 0) {
    throw new HttpError(404, 'Video is not in this custom playlist');
  }
  res.json({
    success: true,
    playlistId: playlist.id,
    videoId: parsed.data.videoId,
  });
});
