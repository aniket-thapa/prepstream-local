import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const profileRouter = Router();

const avatarColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'avatarColor must be a hex color like #3B82F6');

const appStateUpdateSchema = z
  .object({
    defaultPlaybackSpeed: z.number().finite().min(0.25).max(4).optional(),
    autoplayNext: z.boolean().optional(),
    theaterMode: z.boolean().optional(),
    skipSilenceEnabled: z.boolean().optional(),
    skipSilenceSpeed: z
      .number()
      .finite()
      .min(1.5, 'skipSilenceSpeed must be at least 1.5')
      .max(4, 'skipSilenceSpeed cannot exceed 4')
      .optional(),
    skipSilenceThresholdDb: z
      .number()
      .finite()
      .min(-55, 'skipSilenceThresholdDb must be at least -55')
      .max(-15, 'skipSilenceThresholdDb cannot exceed -15')
      .optional(),
    skipSilenceMinMs: z
      .number()
      .int('skipSilenceMinMs must be an integer')
      .min(200, 'skipSilenceMinMs must be at least 200')
      .max(1500, 'skipSilenceMinMs cannot exceed 1500')
      .optional(),
  })
  .strict();

const createProfileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  avatarColor: avatarColorSchema.optional(),
  dailyGoalMins: z.number().int().min(1).max(1440).optional(),
});

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1, 'Name cannot be empty').max(80).optional(),
    avatarColor: avatarColorSchema.optional(),
    dailyGoalMins: z.number().int().min(1).max(1440).optional(),
    appState: appStateUpdateSchema.optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.avatarColor !== undefined ||
      value.dailyGoalMins !== undefined ||
      (value.appState !== undefined && Object.keys(value.appState).length > 0),
    { message: 'At least one profile field must be provided' },
  );

const idParamsSchema = z.object({
  id: z.string().trim().min(1, 'Profile id is required'),
});

const profileInclude = {
  appState: {
    select: {
      defaultPlaybackSpeed: true,
      autoplayNext: true,
      theaterMode: true,
      skipSilenceEnabled: true,
      skipSilenceSpeed: true,
      skipSilenceThresholdDb: true,
      skipSilenceMinMs: true,
      totalSilenceSavedSecs: true,
    },
  },
} satisfies Prisma.ProfileInclude;

type ProfileWithState = Prisma.ProfileGetPayload<{ include: typeof profileInclude }>;

function toProfileDto(profile: ProfileWithState) {
  return {
    id: profile.id,
    name: profile.name,
    avatarColor: profile.avatarColor,
    dailyGoalMins: profile.dailyGoalMins,
    createdAt: profile.createdAt.toISOString(),
    appState: profile.appState
      ? {
          defaultPlaybackSpeed: profile.appState.defaultPlaybackSpeed,
          autoplayNext: profile.appState.autoplayNext,
          theaterMode: profile.appState.theaterMode,
          skipSilenceEnabled: profile.appState.skipSilenceEnabled,
          skipSilenceSpeed: profile.appState.skipSilenceSpeed,
          skipSilenceThresholdDb: profile.appState.skipSilenceThresholdDb,
          skipSilenceMinMs: profile.appState.skipSilenceMinMs,
          totalSilenceSavedSecs: profile.appState.totalSilenceSavedSecs,
        }
      : null,
  };
}

const videoRefShape = {
  driveFileId: z.string().trim().max(300).optional(),
  fileHash: z.string().trim().max(128).optional(),
  fileName: z.string().trim().max(500).optional(),
};

const videoRefSchema = z
  .object(videoRefShape)
  .refine((value) => Boolean(value.driveFileId || value.fileHash || value.fileName), {
    message: 'driveFileId, fileHash, or fileName is required',
  });

const playlistBackupSchema = z
  .object({
    folderPath: z.string().trim().max(2000).optional(),
    title: z.string().trim().max(200).optional(),
    examTag: z.string().trim().min(1).max(80),
    subject: z.string().trim().min(1).max(80),
    teacher: z.string().trim().min(1).max(80),
    silenceThresholdDb: z.number().finite().min(-55).max(-15).nullable().optional(),
  })
  .refine((value) => Boolean(value.folderPath || value.title), {
    message: 'folderPath or title is required',
  });

const progressBackupSchema = z.object({
  ...videoRefShape,
  lastPositionSec: z.number().finite().min(0),
  maxWatchedSec: z.number().finite().min(0).optional(),
  isCompleted: z.boolean().optional().default(false),
  completedAt: z.string().optional().nullable(),
});

const noteBackupSchema = z.object({
  ...videoRefShape,
  timestampSec: z.number().finite().min(0),
  title: z.string().trim().min(1).max(200),
  content: z.string().max(20_000).optional().default(''),
  tag: z.enum(['FORMULA', 'DOUBT', 'REVISION', 'PYQ', 'TRICK']).optional().default('REVISION'),
  createdAt: z.string().optional(),
});

const customPlaylistBackupSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional().default(''),
  isSystem: z.boolean().optional(),
  items: z
    .array(
      z.object({
        ...videoRefShape,
        sortOrder: z.number().int().min(0).optional(),
      }),
    )
    .max(5000)
    .optional()
    .default([]),
});

const backupSchema = z.object({
  format: z.literal('prepstream-backup'),
  version: z.number().int().min(1).max(10),
  exportedAt: z.string().optional(),
  profile: z.unknown().optional(),
  appState: appStateUpdateSchema.nullable().optional(),
  playlists: z.array(playlistBackupSchema).max(5000).optional().default([]),
  progress: z.array(progressBackupSchema).max(20_000).optional().default([]),
  notes: z.array(noteBackupSchema).max(20_000).optional().default([]),
  customPlaylists: z.array(customPlaylistBackupSchema).max(1000).optional().default([]),
});

function parseBackupDate(value: string | null | undefined, fallback: Date | null): Date | null {
  if (!value) {
    return fallback;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

profileRouter.get('/profiles', async (_req, res) => {
  const profiles = await prisma.profile.findMany({
    orderBy: { createdAt: 'asc' },
    include: profileInclude,
  });
  res.json(profiles.map(toProfileDto));
});

profileRouter.post('/profiles', async (req, res) => {
  const parsed = createProfileSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid profile payload',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const profile = await tx.profile.create({
        data: {
          name: parsed.data.name,
          avatarColor: parsed.data.avatarColor ?? '#3B82F6',
          dailyGoalMins: parsed.data.dailyGoalMins ?? 180,
        },
      });
      await tx.appState.create({ data: { profileId: profile.id } });
      await tx.customPlaylist.create({
        data: {
          profileId: profile.id,
          title: 'Watch Later',
          description: 'Saved lectures to watch next.',
          isSystem: true,
        },
      });
      return tx.profile.findUniqueOrThrow({
        where: { id: profile.id },
        include: profileInclude,
      });
    });
    res.status(201).json(toProfileDto(created));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new HttpError(409, 'Profile name already exists');
    }
    throw error;
  }
});

profileRouter.patch('/profiles/:id', async (req, res) => {
  const parsedId = idParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid profile id' });
    return;
  }
  const parsed = updateProfileSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid profile update',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const existing = await prisma.profile.findUnique({ where: { id: parsedId.data.id } });
  if (!existing) {
    throw new HttpError(404, 'Profile not found');
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.profile.update({
        where: { id: existing.id },
        data: {
          name: parsed.data.name,
          avatarColor: parsed.data.avatarColor,
          dailyGoalMins: parsed.data.dailyGoalMins,
        },
      });
      if (parsed.data.appState) {
        await tx.appState.upsert({
          where: { profileId: existing.id },
          update: parsed.data.appState,
          create: { profileId: existing.id, ...parsed.data.appState },
        });
      }
      return tx.profile.findUniqueOrThrow({
        where: { id: existing.id },
        include: profileInclude,
      });
    });
    res.json(toProfileDto(updated));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new HttpError(409, 'Profile name already exists');
    }
    throw error;
  }
});

profileRouter.get('/profiles/export', async (req, res) => {
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const [appState, playlists, progressRows, notes, customPlaylists] = await Promise.all([
    prisma.appState.findUnique({ where: { profileId: profile.id } }),
    prisma.playlist.findMany({
      where: { rootFolder: { isRemoved: false } },
      orderBy: { title: 'asc' },
      select: {
        folderPath: true,
        title: true,
        examTag: true,
        subject: true,
        teacher: true,
        silenceThresholdDb: true,
      },
    }),
    prisma.videoProgress.findMany({
      where: {
        profileId: profile.id,
        video: { playlist: { rootFolder: { isRemoved: false } } },
      },
      orderBy: { updatedAt: 'asc' },
      include: { video: { select: { driveFileId: true, fileHash: true, fileName: true } } },
    }),
    prisma.bookmarkNote.findMany({
      where: {
        profileId: profile.id,
        video: { playlist: { rootFolder: { isRemoved: false } } },
      },
      orderBy: { createdAt: 'asc' },
      include: { video: { select: { driveFileId: true, fileHash: true, fileName: true } } },
    }),
    prisma.customPlaylist.findMany({
      where: { profileId: profile.id },
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
      include: {
        items: {
          where: { video: { playlist: { rootFolder: { isRemoved: false } } } },
          orderBy: { sortOrder: 'asc' },
          include: {
            video: { select: { driveFileId: true, fileHash: true, fileName: true } },
          },
        },
      },
    }),
  ]);

  const payload = {
    format: 'prepstream-backup' as const,
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: {
      name: profile.name,
      avatarColor: profile.avatarColor,
      dailyGoalMins: profile.dailyGoalMins,
    },
    appState: appState
      ? {
          defaultPlaybackSpeed: appState.defaultPlaybackSpeed,
          autoplayNext: appState.autoplayNext,
          theaterMode: appState.theaterMode,
          skipSilenceEnabled: appState.skipSilenceEnabled,
          skipSilenceSpeed: appState.skipSilenceSpeed,
          skipSilenceThresholdDb: appState.skipSilenceThresholdDb,
          skipSilenceMinMs: appState.skipSilenceMinMs,
        }
      : null,
    playlists,
    progress: progressRows.map((row) => ({
      ...(row.video.driveFileId ? { driveFileId: row.video.driveFileId } : {}),
      fileHash: row.video.fileHash,
      fileName: row.video.fileName,
      lastPositionSec: row.lastPositionSec,
      maxWatchedSec: row.maxWatchedSec,
      isCompleted: row.isCompleted,
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    })),
    notes: notes.map((note) => ({
      ...(note.video.driveFileId ? { driveFileId: note.video.driveFileId } : {}),
      fileHash: note.video.fileHash,
      fileName: note.video.fileName,
      timestampSec: note.timestampSec,
      title: note.title,
      content: note.content,
      tag: note.tag,
      createdAt: note.createdAt.toISOString(),
    })),
    customPlaylists: customPlaylists.map((playlist) => ({
      title: playlist.title,
      description: playlist.description,
      isSystem: playlist.isSystem,
      items: playlist.items.map((item) => ({
        ...(item.video.driveFileId ? { driveFileId: item.video.driveFileId } : {}),
        fileHash: item.video.fileHash,
        fileName: item.video.fileName,
        sortOrder: item.sortOrder,
      })),
    })),
  };

  const dateStamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="prepstream-backup-${dateStamp}.json"`,
  );
  res.send(JSON.stringify(payload, null, 2));
});

profileRouter.post('/profiles/import', async (req, res) => {
  const parsed = backupSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid PrepStream backup file',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const [allVideos, allPlaylists] = await Promise.all([
    prisma.video.findMany({
      where: { playlist: { rootFolder: { isRemoved: false } } },
      select: { id: true, driveFileId: true, fileHash: true, fileName: true, durationSec: true },
    }),
    prisma.playlist.findMany({
      where: { rootFolder: { isRemoved: false } },
      select: { id: true, folderPath: true, title: true },
    }),
  ]);

  const videosByDriveId = new Map<string, (typeof allVideos)[number]>();
  const videosByHash = new Map<string, (typeof allVideos)[number]>();
  const videosByName = new Map<string, (typeof allVideos)[number]>();
  const videosByNameLower = new Map<string, (typeof allVideos)[number]>();
  for (const video of allVideos) {
    if (video.driveFileId && !videosByDriveId.has(video.driveFileId)) {
      videosByDriveId.set(video.driveFileId, video);
    }
    if (!videosByHash.has(video.fileHash)) {
      videosByHash.set(video.fileHash, video);
    }
    if (!videosByName.has(video.fileName)) {
      videosByName.set(video.fileName, video);
    }
    const lower = video.fileName.toLowerCase();
    if (!videosByNameLower.has(lower)) {
      videosByNameLower.set(lower, video);
    }
  }

  const resolveVideo = (ref: { driveFileId?: string; fileHash?: string; fileName?: string }) => {
    if (ref.driveFileId) {
      const byDriveId = videosByDriveId.get(ref.driveFileId);
      if (byDriveId) {
        return byDriveId;
      }
    }
    if (ref.fileHash) {
      const byHash = videosByHash.get(ref.fileHash);
      if (byHash) {
        return byHash;
      }
    }
    if (ref.fileName) {
      return videosByName.get(ref.fileName) ?? videosByNameLower.get(ref.fileName.toLowerCase());
    }
    return undefined;
  };

  const playlistsByPath = new Map(allPlaylists.map((playlist) => [playlist.folderPath, playlist]));
  const playlistsByTitle = new Map<string, (typeof allPlaylists)[number]>();
  for (const playlist of allPlaylists) {
    if (!playlistsByTitle.has(playlist.title)) {
      playlistsByTitle.set(playlist.title, playlist);
    }
  }

  let playlistsMatched = 0;
  let playlistsUnmatched = 0;
  for (const backupPlaylist of parsed.data.playlists) {
    const target =
      (backupPlaylist.folderPath ? playlistsByPath.get(backupPlaylist.folderPath) : undefined) ??
      (backupPlaylist.title ? playlistsByTitle.get(backupPlaylist.title) : undefined);
    if (!target) {
      playlistsUnmatched += 1;
      continue;
    }
    await prisma.playlist.update({
      where: { id: target.id },
      data: {
        examTag: backupPlaylist.examTag,
        subject: backupPlaylist.subject,
        teacher: backupPlaylist.teacher,
        ...(backupPlaylist.silenceThresholdDb !== undefined
          ? { silenceThresholdDb: backupPlaylist.silenceThresholdDb }
          : {}),
      },
    });
    playlistsMatched += 1;
  }

  let appStateImported = false;
  const backupAppState = parsed.data.appState;
  if (backupAppState && Object.keys(backupAppState).length > 0) {
    await prisma.appState.upsert({
      where: { profileId: profile.id },
      update: backupAppState,
      create: { profileId: profile.id, ...backupAppState },
    });
    appStateImported = true;
  }

  let unmatchedVideos = 0;
  let progressImported = 0;
  for (const backupProgress of parsed.data.progress) {
    const video = resolveVideo(backupProgress);
    if (!video) {
      unmatchedVideos += 1;
      continue;
    }
    const duration = video.durationSec > 0 ? video.durationSec : 0;
    const position =
      duration > 0
        ? Math.min(Math.max(0, backupProgress.lastPositionSec), duration)
        : Math.max(0, backupProgress.lastPositionSec);
    const maxWatchedRaw = Math.max(backupProgress.maxWatchedSec ?? 0, position);
    const maxWatched =
      duration > 0 ? Math.min(maxWatchedRaw, duration) : maxWatchedRaw;
    const completedAt = backupProgress.isCompleted
      ? parseBackupDate(backupProgress.completedAt, new Date())
      : null;

    await prisma.videoProgress.upsert({
      where: { profileId_videoId: { profileId: profile.id, videoId: video.id } },
      update: {
        lastPositionSec: position,
        maxWatchedSec: maxWatched,
        isCompleted: backupProgress.isCompleted,
        completedAt,
      },
      create: {
        profileId: profile.id,
        videoId: video.id,
        lastPositionSec: position,
        maxWatchedSec: maxWatched,
        isCompleted: backupProgress.isCompleted,
        completedAt,
      },
    });
    progressImported += 1;
  }

  let notesImported = 0;
  for (const backupNote of parsed.data.notes) {
    const video = resolveVideo(backupNote);
    if (!video) {
      unmatchedVideos += 1;
      continue;
    }
    const timestampSec =
      video.durationSec > 0
        ? Math.min(Math.max(0, backupNote.timestampSec), video.durationSec)
        : Math.max(0, backupNote.timestampSec);
    const existing = await prisma.bookmarkNote.findFirst({
      where: {
        profileId: profile.id,
        videoId: video.id,
        timestampSec,
        title: backupNote.title,
      },
      select: { id: true },
    });
    if (existing) {
      await prisma.bookmarkNote.update({
        where: { id: existing.id },
        data: { content: backupNote.content, tag: backupNote.tag },
      });
    } else {
      await prisma.bookmarkNote.create({
        data: {
          profileId: profile.id,
          videoId: video.id,
          timestampSec,
          title: backupNote.title,
          content: backupNote.content,
          tag: backupNote.tag,
          createdAt: parseBackupDate(backupNote.createdAt, new Date()) ?? new Date(),
        },
      });
    }
    notesImported += 1;
  }

  let customPlaylistsImported = 0;
  let customPlaylistItemsImported = 0;
  for (const backupPlaylist of parsed.data.customPlaylists) {
    const existing = await prisma.customPlaylist.findFirst({
      where: { profileId: profile.id, title: backupPlaylist.title },
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    });
    const target = existing
      ? await prisma.customPlaylist.update({
          where: { id: existing.id },
          data: { description: backupPlaylist.description },
        })
      : await prisma.customPlaylist.create({
          data: {
            profileId: profile.id,
            title: backupPlaylist.title,
            description: backupPlaylist.description,
            isSystem: false,
          },
        });
    customPlaylistsImported += 1;

    const items = backupPlaylist.items ?? [];
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item) continue;
      const video = resolveVideo(item);
      if (!video) {
        unmatchedVideos += 1;
        continue;
      }
      const sortOrder = item.sortOrder ?? index;
      await prisma.customPlaylistItem.upsert({
        where: {
          customPlaylistId_videoId: {
            customPlaylistId: target.id,
            videoId: video.id,
          },
        },
        update: { sortOrder },
        create: {
          customPlaylistId: target.id,
          videoId: video.id,
          sortOrder,
        },
      });
      customPlaylistItemsImported += 1;
    }
  }

  res.json({
    success: true,
    profileId: profile.id,
    summary: {
      appStateImported,
      playlistsMatched,
      playlistsUnmatched,
      progressImported,
      notesImported,
      customPlaylistsImported,
      customPlaylistItemsImported,
      unmatchedVideos,
    },
  });
});
