import { prisma } from '../db/prisma.js';
import { addDaysLocal, dateStrToUtcMs, localDateStr } from '../utils/date.js';

export async function computeStudyStreak(
  profileId: string,
): Promise<{ current: number; longest: number }> {
  const grouped = await prisma.studySession.groupBy({
    by: ['dateStr'],
    where: { profileId },
    _sum: { watchedSecs: true },
  });

  const activeDates = new Set(
    grouped
      .filter((row) => (row._sum.watchedSecs ?? 0) > 0)
      .map((row) => row.dateStr),
  );
  if (activeDates.size === 0) {
    return { current: 0, longest: 0 };
  }

  let cursor = new Date();
  if (!activeDates.has(localDateStr(cursor))) {
    cursor = addDaysLocal(cursor, -1);
  }
  let current = 0;
  while (activeDates.has(localDateStr(cursor))) {
    current += 1;
    cursor = addDaysLocal(cursor, -1);
  }

  const sorted = [...activeDates].sort();
  let longest = 0;
  let run = 0;
  let previousMs: number | null = null;
  for (const dateStr of sorted) {
    const ms = dateStrToUtcMs(dateStr);
    if (Number.isNaN(ms)) {
      continue;
    }
    if (previousMs !== null && ms - previousMs === 86_400_000) {
      run += 1;
    } else {
      run = 1;
    }
    longest = Math.max(longest, run);
    previousMs = ms;
  }

  return { current, longest };
}

export function heatmapLevel(seconds: number): number {
  const minutes = seconds / 60;
  if (minutes <= 0) return 0;
  if (minutes < 30) return 1;
  if (minutes < 60) return 2;
  if (minutes < 120) return 3;
  return 4;
}
