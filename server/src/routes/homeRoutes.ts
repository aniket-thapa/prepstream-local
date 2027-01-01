import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import { computeStudyStreak } from '../services/analyticsService.js';
import { localDateStr } from '../utils/date.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';
import { fetchSummaries, sortSummaries } from './playlistRoutes.js';

export const homeRouter = Router();

homeRouter.get('/home', async (req, res) => {
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const today = localDateStr();
  const [summaries, progressRows, todaySessions, streak] = await Promise.all([
    fetchSummaries({}, profile.id),
    prisma.videoProgress.findMany({
      where: {
        profileId: profile.id,
        isCompleted: false,
        lastPositionSec: { gt: 1 },
        video: {
          is: { playlist: { is: { rootFolder: { is: { isRemoved: false } } } } },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 12,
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
                courseKey: true,
                courseTitle: true,
                relativePath: true,
              },
            },
          },
        },
      },
    }),
    prisma.studySession.findMany({
      where: { profileId: profile.id, dateStr: today },
    }),
    computeStudyStreak(profile.id),
  ]);

  const toContinueItem = (row: (typeof progressRows)[number]) => {
    const duration = row.video.durationSec > 0 ? row.video.durationSec : 0;
    const position = Math.max(0, row.lastPositionSec);
    return {
      videoId: row.videoId,
      title: row.video.title,
      playlistId: row.video.playlistId,
      playlistTitle: row.video.playlist.title,
      courseKey: row.video.playlist.courseKey,
      courseTitle: row.video.playlist.courseTitle,
      relativePath: row.video.playlist.relativePath,
      examTag: row.video.playlist.examTag,
      subject: row.video.playlist.subject,
      teacher: row.video.playlist.teacher,
      durationSec: row.video.durationSec,
      lastPositionSec: position,
      progressPercent:
        duration > 0 ? Math.min(100, Math.round((position / duration) * 100)) : 0,
      thumbnailVideoId: row.videoId,
      updatedAt: row.updatedAt.toISOString(),
    };
  };

  const available = progressRows.filter((row) => !row.video.isMissing);
  const continueItems = (available.length > 0 ? available : progressRows).map(toContinueItem);

  const recentPlaylists = sortSummaries(summaries, 'recent').slice(0, 6);
  const pinnedPlaylists = sortSummaries(
    summaries.filter((playlist) => playlist.isPinned),
    'recent',
  ).slice(0, 5);

  const studiedSec = todaySessions.reduce((sum, row) => sum + row.watchedSecs, 0);
  const goalMins = profile.dailyGoalMins > 0 ? profile.dailyGoalMins : 180;
  const goalSec = goalMins * 60;

  res.json({
    profile: {
      id: profile.id,
      name: profile.name,
      avatarColor: profile.avatarColor,
      dailyGoalMins: goalMins,
    },
    continueWatching: continueItems[0] ?? null,
    continueWatchingList: continueItems.slice(0, 4),
    recentPlaylists,
    pinnedPlaylists,
    todayStats: {
      dateStr: today,
      studiedSec: Math.round(studiedSec),
      goalMins,
      goalSec,
      goalPercent: Math.min(100, Math.round((studiedSec / goalSec) * 100)),
      currentStreak: streak.current,
      longestStreak: streak.longest,
    },
  });
});
