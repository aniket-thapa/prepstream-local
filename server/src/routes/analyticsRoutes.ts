import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import { computeStudyStreak, heatmapLevel } from '../services/analyticsService.js';
import { addDaysLocal, localDateStr } from '../utils/date.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const analyticsRouter = Router();

analyticsRouter.get('/analytics', async (req, res) => {
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const [sessions, subjectGroups, completedVideos, streak, appState] = await Promise.all([
    prisma.studySession.findMany({
      where: { profileId: profile.id },
      select: { dateStr: true, watchedSecs: true, silenceSavedSecs: true },
    }),
    prisma.studySession.groupBy({
      by: ['subject'],
      where: { profileId: profile.id },
      _sum: { watchedSecs: true },
    }),
    prisma.videoProgress.count({
      where: { profileId: profile.id, isCompleted: true },
    }),
    computeStudyStreak(profile.id),
    prisma.appState.findUnique({
      where: { profileId: profile.id },
      select: { totalSilenceSavedSecs: true },
    }),
  ]);

  const totalsByDate = new Map<string, number>();
  for (const session of sessions) {
    totalsByDate.set(
      session.dateStr,
      (totalsByDate.get(session.dateStr) ?? 0) + Math.max(0, session.watchedSecs),
    );
  }

  const today = new Date();
  const todayDateStr = localDateStr(today);
  const todaySilenceSavedSec = sessions.reduce(
    (sum, session) =>
      session.dateStr === todayDateStr
        ? sum + Math.max(0, session.silenceSavedSecs)
        : sum,
    0,
  );
  const heatmap: Array<{
    date: string;
    seconds: number;
    minutes: number;
    level: number;
  }> = [];
  for (let offset = 89; offset >= 0; offset -= 1) {
    const day = addDaysLocal(today, -offset);
    const dateStr = localDateStr(day);
    const seconds = Math.round(totalsByDate.get(dateStr) ?? 0);
    heatmap.push({
      date: dateStr,
      seconds,
      minutes: Math.round(seconds / 60),
      level: heatmapLevel(seconds),
    });
  }

  const totalStudySec = sessions.reduce(
    (sum, session) => sum + Math.max(0, session.watchedSecs),
    0,
  );
  const todayStudySec = totalsByDate.get(todayDateStr) ?? 0;
  const goalMins = profile.dailyGoalMins > 0 ? profile.dailyGoalMins : 180;

  const subjectsRaw = subjectGroups
    .map((group) => ({
      subject: group.subject || 'Uncategorized',
      seconds: Math.round(Math.max(0, group._sum.watchedSecs ?? 0)),
    }))
    .filter((entry) => entry.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds);
  const subjectTotal = subjectsRaw.reduce((sum, entry) => sum + entry.seconds, 0);
  const subjects = subjectsRaw.map((entry) => ({
    subject: entry.subject,
    seconds: entry.seconds,
    hours: Math.round((entry.seconds / 3600) * 100) / 100,
    percent:
      subjectTotal > 0 ? Math.round((entry.seconds / subjectTotal) * 1000) / 10 : 0,
  }));

  res.json({
    currentStreak: streak.current,
    longestStreak: streak.longest,
    todayStudySec: Math.round(todayStudySec),
    dailyGoalMins: goalMins,
    todayGoalPercent: Math.min(100, Math.round((todayStudySec / (goalMins * 60)) * 100)),
    totalStudySec: Math.round(totalStudySec),
    totalHours: Math.round((totalStudySec / 3600) * 100) / 100,
    totalCompletedVideos: completedVideos,
    totalSilenceSavedSecs: Math.round(Math.max(0, appState?.totalSilenceSavedSecs ?? 0)),
    todaySilenceSavedSecs: Math.round(Math.max(0, todaySilenceSavedSec)),
    heatmap,
    subjects,
    generatedAt: new Date().toISOString(),
  });
});
