import { prisma } from '../db/prisma.js';
import { localDateStr } from '../utils/date.js';
import { HttpError } from '../utils/httpError.js';

export interface SaveProgressInput {
  profileId: string;
  videoId: string;
  lastPositionSec: number;
  watchedDeltaSec?: number;
  silenceSavedDeltaSec?: number;
}

const AUTO_COMPLETE_RATIO = 0.92;
const NEAR_END_SECONDS = 30;
const MAX_WATCHED_DELTA_PER_REQUEST = 10;
const MAX_SILENCE_SAVED_DELTA_PER_REQUEST = 30;

export async function saveVideoProgress(input: SaveProgressInput) {
  const video = await prisma.video.findUnique({
    where: { id: input.videoId },
    include: {
      playlist: {
        select: {
          id: true,
          subject: true,
          rootFolder: { select: { isRemoved: true } },
        },
      },
    },
  });
  if (!video || video.playlist.rootFolder.isRemoved) {
    throw new HttpError(404, 'Video not found');
  }

  const duration = video.durationSec > 0 ? video.durationSec : 0;
  const rawPosition = Number.isFinite(input.lastPositionSec) ? input.lastPositionSec : 0;
  const position =
    duration > 0
      ? Math.min(Math.max(0, rawPosition), duration)
      : Math.max(0, rawPosition);
  const delta = Math.min(
    Math.max(0, Number.isFinite(input.watchedDeltaSec ?? 0) ? input.watchedDeltaSec ?? 0 : 0),
    MAX_WATCHED_DELTA_PER_REQUEST,
  );
  const silenceDelta = Math.min(
    Math.max(
      0,
      Number.isFinite(input.silenceSavedDeltaSec ?? 0) ? input.silenceSavedDeltaSec ?? 0 : 0,
    ),
    MAX_SILENCE_SAVED_DELTA_PER_REQUEST,
  );

  const existing = await prisma.videoProgress.findUnique({
    where: {
      profileId_videoId: { profileId: input.profileId, videoId: video.id },
    },
  });

  const ratioReached = duration > 0 && position / duration >= AUTO_COMPLETE_RATIO;
  const nearEndReached =
    duration > NEAR_END_SECONDS && duration - position < NEAR_END_SECONDS;
  const autoComplete = ratioReached || nearEndReached;
  const isCompleted = Boolean(existing?.isCompleted || autoComplete);
  const completedAt = existing?.isCompleted
    ? existing.completedAt ?? new Date()
    : autoComplete
      ? new Date()
      : null;
  const now = new Date();

  const progress = await prisma.$transaction(async (tx) => {
    const saved = await tx.videoProgress.upsert({
      where: {
        profileId_videoId: { profileId: input.profileId, videoId: video.id },
      },
      update: {
        lastPositionSec: position,
        maxWatchedSec: Math.max(existing?.maxWatchedSec ?? 0, position),
        isCompleted,
        completedAt,
      },
      create: {
        profileId: input.profileId,
        videoId: video.id,
        lastPositionSec: position,
        maxWatchedSec: position,
        isCompleted,
        completedAt,
      },
    });

    const cutoff = new Date(now.getTime() - 30 * 60 * 1000);
    const latestHistory = await tx.watchHistory.findFirst({
      where: { profileId: input.profileId, videoId: video.id },
      orderBy: [{ watchedAt: 'desc' }, { id: 'desc' }],
    });

    if (latestHistory && latestHistory.watchedAt >= cutoff) {
      await tx.watchHistory.update({
        where: { id: latestHistory.id },
        data: {
          playlistId: video.playlistId,
          positionSec: position,
          watchedDeltaSec: latestHistory.watchedDeltaSec + delta,
          watchedAt: now,
        },
      });
    } else {
      await tx.watchHistory.create({
        data: {
          profileId: input.profileId,
          videoId: video.id,
          playlistId: video.playlistId,
          positionSec: position,
          watchedDeltaSec: delta,
          watchedAt: now,
        },
      });
    }

    if (delta > 0 || silenceDelta > 0) {
      const dateStr = localDateStr(now);
      const subject = video.playlist.subject || 'Uncategorized';
      await tx.studySession.upsert({
        where: {
          profileId_dateStr_subject: {
            profileId: input.profileId,
            dateStr,
            subject,
          },
        },
        update: {
          ...(delta > 0 ? { watchedSecs: { increment: delta } } : {}),
          ...(silenceDelta > 0 ? { silenceSavedSecs: { increment: silenceDelta } } : {}),
        },
        create: {
          profileId: input.profileId,
          dateStr,
          subject,
          watchedSecs: delta,
          silenceSavedSecs: silenceDelta,
        },
      });
    }

    await tx.appState.upsert({
      where: { profileId: input.profileId },
      update: {
        lastOpenedPlaylistId: video.playlistId,
        lastPlayedVideoId: video.id,
        ...(silenceDelta > 0
          ? { totalSilenceSavedSecs: { increment: silenceDelta } }
          : {}),
      },
      create: {
        profileId: input.profileId,
        lastOpenedPlaylistId: video.playlistId,
        lastPlayedVideoId: video.id,
        totalSilenceSavedSecs: silenceDelta,
      },
    });

    return saved;
  });

  return {
    video,
    progress,
    autoCompleted: autoComplete && !existing?.isCompleted,
  };
}

export function serializeProgress(progress: {
  lastPositionSec: number;
  maxWatchedSec: number;
  isCompleted: boolean;
  completedAt: Date | null;
  updatedAt: Date;
}) {
  return {
    lastPositionSec: progress.lastPositionSec,
    maxWatchedSec: progress.maxWatchedSec,
    isCompleted: progress.isCompleted,
    completedAt: progress.completedAt ? progress.completedAt.toISOString() : null,
    updatedAt: progress.updatedAt.toISOString(),
  };
}
