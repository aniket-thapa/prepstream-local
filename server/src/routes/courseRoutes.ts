import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import {
  buildPlaylistDetailPayload,
  fetchSummaries,
  playlistListInclude,
  type PlaylistDetailPayload,
  type PlaylistListRow,
  type PlaylistSummaryDto,
} from './playlistRoutes.js';
import { naturalCompare } from '../utils/naturalSort.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const courseRouter = Router();

const listQuerySchema = z.object({
  examTag: z.string().trim().optional(),
  subject: z.string().trim().optional(),
  teacher: z.string().trim().optional(),
  sourceType: z.enum(['ALL', 'LOCAL', 'GDRIVE']).optional(),
  source: z.enum(['ALL', 'LOCAL', 'GDRIVE']).optional(),
  search: z.string().trim().optional(),
  sort: z.enum(['recent', 'title', 'progress', 'remaining', 'videos']).optional(),
});

const courseKeyParamsSchema = z.object({
  courseKey: z.string().trim().min(1, 'Course key is required').max(200),
});

const updateCourseSchema = z
  .object({
    courseTitle: z.string().trim().min(1, 'Course title cannot be empty').max(200).optional(),
    examTag: z.string().trim().min(1, 'Exam tag cannot be empty').max(80).optional(),
    subject: z.string().trim().min(1, 'Subject cannot be empty').max(80).optional(),
    teacher: z.string().trim().min(1, 'Teacher cannot be empty').max(120).optional(),
    preferredSpeed: z
      .number()
      .min(0.25, 'Speed must be at least 0.25x')
      .max(4, 'Speed cannot exceed 4x')
      .optional(),
    isPinned: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

export interface CourseSummaryDto {
  courseKey: string;
  title: string;
  rootFolderId: string;
  sourceType: string;
  examTag: string;
  subject: string;
  teacher: string;
  isOnline: boolean;
  isPinned: boolean;
  topicCount: number;
  totalVideos: number;
  completedVideos: number;
  progressPercent: number;
  totalDurationSec: number;
  remainingDurationSec: number;
  remainingAtSpeedSec: number;
  remainingAt2xSec: number;
  documentCount: number;
  preferredSpeed: number;
  coverThumbnailVideoId: string | null;
  lastOpenedAt: string | null;
  lastVideoId: string | null;
  singlePlaylistId: string | null;
  updatedAt: string;
}

function sortTopics(topics: PlaylistSummaryDto[]): PlaylistSummaryDto[] {
  return [...topics].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      naturalCompare(a.relativePath, b.relativePath) ||
      naturalCompare(a.title, b.title) ||
      a.id.localeCompare(b.id),
  );
}

function pickMetadataValue(
  topics: PlaylistSummaryDto[],
  selector: (topic: PlaylistSummaryDto) => string,
  placeholders: Set<string>,
  fallback: string,
): string {
  for (const topic of topics) {
    const value = selector(topic).trim();
    if (value && !placeholders.has(value)) {
      return value;
    }
  }
  const first = topics[0];
  return first ? selector(first) : fallback;
}

function buildCourseSummary(
  courseKey: string,
  inputTopics: PlaylistSummaryDto[],
  lastVideoId: string | null,
): CourseSummaryDto {
  const topics = sortTopics(inputTopics);
  const first = topics[0]!;

  let totalVideos = 0;
  let completedVideos = 0;
  let totalDurationSec = 0;
  let remainingDurationSec = 0;
  let documentCount = 0;
  let isOnline = true;
  let isPinned = false;
  let lastOpenedAt: string | null = null;
  let latestUpdatedAt = first.updatedAt;

  for (const topic of topics) {
    totalVideos += topic.videoCount;
    completedVideos += topic.completedCount;
    totalDurationSec += topic.totalDurationSec;
    remainingDurationSec += topic.remainingSec;
    documentCount += topic.documentCount;
    if (!topic.isOnline) {
      isOnline = false;
    }
    if (topic.isPinned) {
      isPinned = true;
    }
    if (topic.lastOpenedAt && (!lastOpenedAt || topic.lastOpenedAt > lastOpenedAt)) {
      lastOpenedAt = topic.lastOpenedAt;
    }
    if (topic.updatedAt > latestUpdatedAt) {
      latestUpdatedAt = topic.updatedAt;
    }
  }

  const speedSource =
    [...topics]
      .filter((topic) => topic.lastOpenedAt)
      .sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''))[0] ??
    topics.find((topic) => topic.preferredSpeed > 1) ??
    first;
  const preferredSpeed = speedSource.preferredSpeed > 0 ? speedSource.preferredSpeed : 1;

  const coverSource =
    [...topics]
      .filter((topic) => topic.lastOpenedAt && topic.thumbnailVideoId)
      .sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''))[0] ??
    topics.find((topic) => topic.thumbnailVideoId) ??
    first;

  const title =
    topics.find((topic) => topic.courseTitle.trim().length > 0)?.courseTitle.trim() ||
    first.title;
  const rootFolderId =
    topics.find((topic) => topic.rootFolderId)?.rootFolderId ?? first.rootFolderId;

  return {
    courseKey,
    title,
    rootFolderId,
    sourceType: first.sourceType,
    examTag: pickMetadataValue(
      topics,
      (topic) => topic.examTag,
      new Set(['General']),
      'General',
    ),
    subject: pickMetadataValue(
      topics,
      (topic) => topic.subject,
      new Set(['Uncategorized']),
      'Uncategorized',
    ),
    teacher: pickMetadataValue(
      topics,
      (topic) => topic.teacher,
      new Set(['Unknown']),
      'Unknown',
    ),
    isOnline,
    isPinned,
    topicCount: topics.length,
    totalVideos,
    completedVideos,
    progressPercent:
      totalVideos > 0 ? Math.round((completedVideos / totalVideos) * 100) : 0,
    totalDurationSec: Math.round(totalDurationSec),
    remainingDurationSec: Math.round(remainingDurationSec),
    remainingAtSpeedSec: Math.round(remainingDurationSec / preferredSpeed),
    remainingAt2xSec: Math.round(remainingDurationSec / 2),
    documentCount,
    preferredSpeed,
    coverThumbnailVideoId: coverSource.thumbnailVideoId ?? null,
    lastOpenedAt,
    lastVideoId,
    singlePlaylistId: topics.length === 1 ? first.id : null,
    updatedAt: latestUpdatedAt,
  };
}

async function loadLastVideoByCourse(profileId: string | null): Promise<{
  byCourse: Map<string, string>;
  appStateLastVideoId: string | null;
  appStateLastCourseKey: string | null;
}> {
  const byCourse = new Map<string, string>();
  if (!profileId) {
    return { byCourse, appStateLastVideoId: null, appStateLastCourseKey: null };
  }

  const [progressRows, appState] = await Promise.all([
    prisma.videoProgress.findMany({
      where: { profileId },
      orderBy: { updatedAt: 'desc' },
      take: 500,
      select: {
        videoId: true,
        video: {
          select: {
            isMissing: true,
            playlist: {
              select: {
                courseKey: true,
                rootFolder: { select: { isRemoved: true } },
              },
            },
          },
        },
      },
    }),
    prisma.appState.findUnique({
      where: { profileId },
      select: { lastPlayedVideoId: true },
    }),
  ]);

  for (const row of progressRows) {
    if (row.video.isMissing) {
      continue;
    }
    const playlist = row.video.playlist;
    if (playlist.rootFolder.isRemoved || !playlist.courseKey) {
      continue;
    }
    if (!byCourse.has(playlist.courseKey)) {
      byCourse.set(playlist.courseKey, row.videoId);
    }
  }

  let appStateLastVideoId: string | null = appState?.lastPlayedVideoId ?? null;
  let appStateLastCourseKey: string | null = null;
  if (appStateLastVideoId) {
    const lastVideo = await prisma.video.findUnique({
      where: { id: appStateLastVideoId },
      select: {
        isMissing: true,
        playlist: {
          select: {
            courseKey: true,
            rootFolder: { select: { isRemoved: true } },
          },
        },
      },
    });
    if (!lastVideo || lastVideo.isMissing || lastVideo.playlist.rootFolder.isRemoved) {
      appStateLastVideoId = null;
    } else {
      appStateLastCourseKey = lastVideo.playlist.courseKey || null;
    }
  }

  return { byCourse, appStateLastVideoId, appStateLastCourseKey };
}

function sortCourseSummaries(list: CourseSummaryDto[], sort: string): CourseSummaryDto[] {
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
      sorted.sort(
        (a, b) =>
          a.remainingDurationSec - b.remainingDurationSec || naturalCompare(a.title, b.title),
      );
      break;
    case 'videos':
      sorted.sort((a, b) => b.totalVideos - a.totalVideos || naturalCompare(a.title, b.title));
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

async function fetchAllCourseSummaries(profileId: string | null) {
  const [summaries, lastPlayed] = await Promise.all([
    fetchSummaries({}, profileId),
    loadLastVideoByCourse(profileId),
  ]);

  const groups = new Map<string, PlaylistSummaryDto[]>();
  for (const summary of summaries) {
    const key = summary.courseKey || `legacy:${summary.id}`;
    const list = groups.get(key) ?? [];
    list.push(summary);
    groups.set(key, list);
  }

  const courses = [...groups.entries()].map(([courseKey, topics]) => {
    const lastVideoId =
      lastPlayed.byCourse.get(courseKey) ??
      (lastPlayed.appStateLastCourseKey === courseKey
        ? lastPlayed.appStateLastVideoId
        : null);
    return {
      course: buildCourseSummary(courseKey, topics, lastVideoId),
      topics: sortTopics(topics).map((topic) => topic.title),
    };
  });

  return courses;
}

courseRouter.get('/courses', async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid courses query',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const { examTag, subject, teacher, search, sort } = parsed.data;
  const rawSourceType = parsed.data.sourceType ?? parsed.data.source;
  const sourceType = rawSourceType === 'ALL' ? undefined : rawSourceType;
  const profile = await resolveActiveProfile(req);
  const allCourses = await fetchAllCourseSummaries(profile?.id ?? null);
  const needle = search?.toLowerCase() ?? '';

  const filtered = allCourses
    .filter(({ course, topics }) => {
      if (examTag && course.examTag !== examTag) {
        return false;
      }
      if (subject && course.subject !== subject) {
        return false;
      }
      if (teacher && course.teacher !== teacher) {
        return false;
      }
      if (sourceType && course.sourceType !== sourceType) {
        return false;
      }
      if (needle) {
        const haystack = [
          course.title,
          course.examTag,
          course.subject,
          course.teacher,
          ...topics,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) {
          return false;
        }
      }
      return true;
    })
    .map((entry) => entry.course);

  res.json(sortCourseSummaries(filtered, sort ?? 'recent'));
});

courseRouter.get('/courses/:courseKey', async (req, res) => {
  const parsedId = courseKeyParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({
      error: 'Invalid course key',
      details: parsedId.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const courseKey = parsedId.data.courseKey;
  const profile = await resolveActiveProfile(req);

  const [allCourses, rawPlaylists] = await Promise.all([
    fetchAllCourseSummaries(profile?.id ?? null),
    prisma.playlist.findMany({
      where: { courseKey, rootFolder: { isRemoved: false } },
      include: playlistListInclude,
      orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
    }),
  ]);

  if (rawPlaylists.length === 0) {
    throw new HttpError(404, 'Course not found');
  }

  const courseEntry = allCourses.find((entry) => entry.course.courseKey === courseKey);
  if (!courseEntry) {
    throw new HttpError(404, 'Course not found');
  }

  const sortedRaw = [...rawPlaylists].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      naturalCompare(a.relativePath, b.relativePath) ||
      naturalCompare(a.title, b.title),
  );
  const topics: PlaylistDetailPayload[] = [];
  for (const playlist of sortedRaw as PlaylistListRow[]) {
    topics.push(await buildPlaylistDetailPayload(playlist, profile?.id ?? null));
  }

  res.json({
    ...courseEntry.course,
    topics,
  });
});

courseRouter.patch('/courses/:courseKey', async (req, res) => {
  const parsedId = courseKeyParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({
      error: 'Invalid course key',
      details: parsedId.error.issues.map((issue) => issue.message),
    });
    return;
  }
  const parsed = updateCourseSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid course update',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const courseKey = parsedId.data.courseKey;
  const existing = await prisma.playlist.findFirst({
    where: { courseKey, rootFolder: { isRemoved: false } },
    select: { id: true },
  });
  if (!existing) {
    throw new HttpError(404, 'Course not found');
  }

  const data: Prisma.PlaylistUpdateManyMutationInput = {};
  if (parsed.data.courseTitle !== undefined) {
    data.courseTitle = parsed.data.courseTitle;
    data.courseTitleOverridden = true;
  }
  if (parsed.data.examTag !== undefined) data.examTag = parsed.data.examTag;
  if (parsed.data.subject !== undefined) data.subject = parsed.data.subject;
  if (parsed.data.teacher !== undefined) data.teacher = parsed.data.teacher;
  if (parsed.data.preferredSpeed !== undefined) data.preferredSpeed = parsed.data.preferredSpeed;
  if (parsed.data.isPinned !== undefined) data.isPinned = parsed.data.isPinned;

  await prisma.$transaction([
    prisma.playlist.updateMany({
      where: { courseKey, rootFolder: { isRemoved: false } },
      data,
    }),
  ]);

  const profile = await resolveActiveProfile(req);
  const allCourses = await fetchAllCourseSummaries(profile?.id ?? null);
  const updated = allCourses.find((entry) => entry.course.courseKey === courseKey)?.course;
  if (!updated) {
    throw new HttpError(404, 'Course not found');
  }
  res.json(updated);
});
