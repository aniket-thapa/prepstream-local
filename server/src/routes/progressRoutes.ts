import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { saveVideoProgress, serializeProgress } from '../services/progressService.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile, resolveProfileForRequest } from '../utils/profile.js';

export const progressRouter = Router();

const progressSchema = z.object({
  videoId: z.string().trim().min(1, 'videoId is required'),
  lastPositionSec: z.number().finite().min(0, 'lastPositionSec must be non-negative'),
  watchedDeltaSec: z.number().finite().min(0).max(600).optional().default(0),
  silenceSavedDeltaSec: z.number().finite().min(0).optional().default(0),
  profileId: z.string().trim().min(1).optional(),
});

const completeSchema = z.object({
  isCompleted: z.boolean().optional(),
});

const videoIdParamsSchema = z.object({
  videoId: z.string().trim().min(1, 'videoId is required'),
});

function parseBeaconBody(raw: unknown): Record<string, unknown> | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return null;
}

async function handleProgressSave(req: Request, rawBody: unknown, allowBodyProfile: boolean) {
  const body = parseBeaconBody(rawBody);
  if (!body) {
    throw new HttpError(400, 'Invalid progress payload');
  }

  const parsed = progressSchema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(
      400,
      `Invalid progress payload: ${parsed.error.issues.map((issue) => issue.message).join(', ')}`,
    );
  }

  const profile = allowBodyProfile
    ? await resolveProfileForRequest(req, parsed.data.profileId)
    : await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const saved = await saveVideoProgress({
    profileId: profile.id,
    videoId: parsed.data.videoId,
    lastPositionSec: parsed.data.lastPositionSec,
    watchedDeltaSec: parsed.data.watchedDeltaSec,
    silenceSavedDeltaSec: parsed.data.silenceSavedDeltaSec,
  });

  return {
    success: true,
    videoId: saved.video.id,
    playlistId: saved.video.playlistId,
    autoCompleted: saved.autoCompleted,
    progress: serializeProgress(saved.progress),
  };
}

progressRouter.post('/progress', async (req, res) => {
  const response = await handleProgressSave(req, req.body, false);
  res.json(response);
});

progressRouter.post('/progress/beacon', async (req, res) => {
  const response = await handleProgressSave(req, req.body, true);
  res.json(response);
});

progressRouter.patch('/progress/:videoId/complete', async (req, res) => {
  const parsedId = videoIdParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid video id' });
    return;
  }
  const parsedBody = completeSchema.safeParse(req.body ?? {});
  if (!parsedBody.success) {
    res.status(400).json({
      error: 'Invalid completion payload',
      details: parsedBody.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const video = await prisma.video.findUnique({
    where: { id: parsedId.data.videoId },
    include: {
      playlist: { select: { rootFolder: { select: { isRemoved: true } } } },
    },
  });
  if (!video || video.playlist.rootFolder.isRemoved) {
    throw new HttpError(404, 'Video not found');
  }

  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const existing = await prisma.videoProgress.findUnique({
    where: {
      profileId_videoId: { profileId: profile.id, videoId: video.id },
    },
  });

  const nextCompleted =
    typeof parsedBody.data.isCompleted === 'boolean'
      ? parsedBody.data.isCompleted
      : !existing?.isCompleted;
  const duration = video.durationSec > 0 ? video.durationSec : 0;
  const now = new Date();

  const progress = await prisma.videoProgress.upsert({
    where: {
      profileId_videoId: { profileId: profile.id, videoId: video.id },
    },
    update: {
      isCompleted: nextCompleted,
      completedAt: nextCompleted ? existing?.completedAt ?? now : null,
      lastPositionSec: nextCompleted
        ? duration > 0
          ? duration
          : existing?.lastPositionSec ?? 0
        : 0,
      maxWatchedSec: nextCompleted
        ? Math.max(existing?.maxWatchedSec ?? 0, duration)
        : existing?.maxWatchedSec ?? 0,
    },
    create: {
      profileId: profile.id,
      videoId: video.id,
      isCompleted: nextCompleted,
      completedAt: nextCompleted ? now : null,
      lastPositionSec: nextCompleted ? duration : 0,
      maxWatchedSec: nextCompleted ? duration : 0,
    },
  });

  res.json({
    success: true,
    videoId: video.id,
    playlistId: video.playlistId,
    progress: serializeProgress(progress),
  });
});
