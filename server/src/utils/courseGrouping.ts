import crypto from 'node:crypto';
import path from 'node:path';
import type { Playlist, Prisma, RootFolder } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { HttpError } from './httpError.js';
import { naturalCompare } from './naturalSort.js';

export type FolderMode = 'SINGLE_COURSE' | 'MULTI_COURSE';

export interface CourseGrouping {
  courseKey: string;
  courseTitle: string;
  relativePath: string;
  topicTitle: string;
}

export function cleanCourseLabel(raw: string): string {
  const cleaned = raw.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length > 0 ? cleaned : raw;
}

export function normalizeFolderMode(value: string | null | undefined): FolderMode {
  return value === 'MULTI_COURSE' ? 'MULTI_COURSE' : 'SINGLE_COURSE';
}

function hashCourseKey(value: string): string {
  return `c_${crypto.createHash('sha256').update(value).digest('hex').slice(0, 16)}`;
}

export function courseKeyForRoot(rootId: string): string {
  return hashCourseKey(rootId);
}

/**
 * Deterministic course + topic grouping shared by local and Drive sync.
 * `relSegments` are the folder path segments from the registered root folder
 * to the playlist folder (empty array when videos sit directly in the root).
 */
export function computeCourseGrouping(
  root: Pick<RootFolder, 'id' | 'name' | 'folderMode'>,
  relSegments: string[],
): CourseGrouping {
  const segments = relSegments.filter((segment) => segment.length > 0);
  const mode = normalizeFolderMode(root.folderMode);

  let courseKey: string;
  let courseTitle: string;
  let relativeSegments: string[];

  if (mode === 'MULTI_COURSE' && segments.length > 0) {
    const topFolder = segments[0] ?? '';
    courseKey = hashCourseKey(`${root.id}::${topFolder}`);
    courseTitle = cleanCourseLabel(topFolder);
    relativeSegments = segments.slice(1);
  } else {
    courseKey = hashCourseKey(root.id);
    courseTitle = cleanCourseLabel(root.name);
    relativeSegments = mode === 'MULTI_COURSE' ? [] : segments;
  }

  const relativePath = relativeSegments.join(' / ');
  const lastSegment = relativeSegments[relativeSegments.length - 1];
  const topicTitle =
    relativeSegments.length === 0 || !lastSegment
      ? 'Overview / General'
      : cleanCourseLabel(lastSegment);

  return { courseKey, courseTitle, relativePath, topicTitle };
}

export function getLocalRelativeSegments(rootAbsPath: string, folderPath: string): string[] {
  const absRoot = path.resolve(rootAbsPath);
  const absFolder = path.resolve(folderPath);
  const relative = path.relative(absRoot, absFolder);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    return [];
  }
  return relative.split(path.sep).filter(Boolean);
}

function parseStoredSegments(raw: string | null | undefined): string[] | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== 'string')) {
      return null;
    }
    return (parsed as string[]).filter((segment) => segment.length > 0);
  } catch {
    return null;
  }
}

export function hasValidStoredDriveSegments(raw: string | null | undefined): boolean {
  return parseStoredSegments(raw) !== null;
}

/**
 * Reconstruct relative folder segments for an existing Drive playlist.
 * Newer rows persist the exact raw Drive folder path; legacy rows fall back to
 * the grouping fields written by earlier syncs.
 */
export function getDriveRelativeSegments(
  root: Pick<RootFolder, 'id' | 'name' | 'folderMode' | 'driveFolderId'>,
  playlist: Pick<
    Playlist,
    | 'driveFolderId'
    | 'courseKey'
    | 'courseTitle'
    | 'relativePath'
    | 'driveRelativeSegments'
    | 'title'
  >,
): string[] {
  const storedSegments = parseStoredSegments(playlist.driveRelativeSegments);
  if (storedSegments !== null) {
    return storedSegments;
  }

  if (!root.driveFolderId || !playlist.driveFolderId) {
    return [];
  }
  if (playlist.driveFolderId === root.driveFolderId) {
    return [];
  }
  const inner = playlist.relativePath
    ? playlist.relativePath.split(' / ').filter(Boolean)
    : [];
  const courseTitle = cleanCourseLabel(playlist.courseTitle?.trim() ?? '');

  if (playlist.courseKey) {
    // Root-keyed courses (SINGLE_COURSE or root-level MULTI_COURSE) keep the
    // complete folder path in relativePath, so edited course titles cannot
    // corrupt folder reconstruction during a folderMode switch.
    if (playlist.courseKey === hashCourseKey(root.id)) {
      return inner;
    }
    // MULTI_COURSE child courses encode the top-level folder as courseTitle.
    if (courseTitle.length > 0) {
      return [courseTitle, ...inner];
    }
    if (inner.length > 0) {
      return inner;
    }
    if (playlist.title && playlist.title !== 'Overview / General') {
      return [playlist.title];
    }
    return [];
  }

  // Legacy Drive rows without a courseKey use the stored current mode.
  if (courseTitle.length > 0) {
    if (root.folderMode === 'MULTI_COURSE' || inner.length > 0) {
      return [courseTitle, ...inner];
    }
  }
  if (inner.length > 0) {
    return inner;
  }
  if (playlist.title && playlist.title !== 'Overview / General') {
    return [playlist.title];
  }
  return [];
}

export function computeGroupingForExistingPlaylist(
  root: Pick<RootFolder, 'id' | 'name' | 'folderMode' | 'sourceType' | 'absPath' | 'driveFolderId'>,
  playlist: Pick<
    Playlist,
    | 'folderPath'
    | 'driveFolderId'
    | 'courseKey'
    | 'courseTitle'
    | 'relativePath'
    | 'driveRelativeSegments'
    | 'title'
  >,
): CourseGrouping {
  const segments =
    root.sourceType === 'GDRIVE'
      ? getDriveRelativeSegments(root, playlist)
      : getLocalRelativeSegments(root.absPath, playlist.folderPath);
  return computeCourseGrouping(root, segments);
}

async function applyTopicSort(
  client: Prisma.TransactionClient,
  rootId: string,
): Promise<void> {
  const playlists = await client.playlist.findMany({
    where: { rootFolderId: rootId },
    select: {
      id: true,
      courseKey: true,
      relativePath: true,
      title: true,
      sortOrder: true,
    },
  });

  const groups = new Map<string, typeof playlists>();
  for (const playlist of playlists) {
    const key = playlist.courseKey || `legacy:${playlist.id}`;
    const list = groups.get(key) ?? [];
    list.push(playlist);
    groups.set(key, list);
  }

  for (const list of groups.values()) {
    list.sort((a, b) => {
      const aRoot = a.relativePath === '';
      const bRoot = b.relativePath === '';
      if (aRoot !== bRoot) {
        return aRoot ? -1 : 1;
      }
      return (
        naturalCompare(a.relativePath, b.relativePath) ||
        naturalCompare(a.title, b.title) ||
        a.id.localeCompare(b.id)
      );
    });
    for (let index = 0; index < list.length; index += 1) {
      const item = list[index];
      if (item && item.sortOrder !== index) {
        await client.playlist.update({
          where: { id: item.id },
          data: { sortOrder: index },
        });
      }
    }
  }
}

/** Sorts topics inside every course of a root and persists their natural sortOrder. */
export async function sortCourseTopicsForRoot(rootId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await applyTopicSort(tx, rootId);
  });
}

function isRecoverableLegacyDriveSegments(
  root: Pick<RootFolder, 'id' | 'driveFolderId'>,
  playlist: Pick<Playlist, 'driveFolderId' | 'courseKey'>,
): boolean {
  if (playlist.driveFolderId && playlist.driveFolderId === root.driveFolderId) {
    return true;
  }
  return Boolean(playlist.courseKey && playlist.courseKey === courseKeyForRoot(root.id));
}

function buildRecomputedPlaylistData(
  grouping: CourseGrouping,
  playlist: {
    title: string;
    titleOverridden: boolean;
    courseTitle: string;
    courseTitleOverridden: boolean;
  },
) {
  const preserveTitle = playlist.titleOverridden && playlist.title.trim().length > 0;
  const preserveCourseTitle =
    playlist.courseTitleOverridden && playlist.courseTitle.trim().length > 0;
  return {
    courseKey: grouping.courseKey,
    courseTitle: preserveCourseTitle ? playlist.courseTitle : grouping.courseTitle,
    relativePath: grouping.relativePath,
    title: preserveTitle ? playlist.title : grouping.topicTitle,
  };
}

/**
 * Recomputes grouping fields + natural topic order for one root using an
 * existing transaction client (for root rename / mode changes).
 */
export async function recomputeRootCourseGroupingInTransaction(
  tx: Prisma.TransactionClient,
  rootId: string,
): Promise<number> {
  const root = await tx.rootFolder.findUnique({ where: { id: rootId } });
  if (!root) {
    return 0;
  }
  const playlists = await tx.playlist.findMany({
    where: { rootFolderId: root.id },
    select: {
      id: true,
      folderPath: true,
      driveFolderId: true,
      courseKey: true,
      courseTitle: true,
      courseTitleOverridden: true,
      relativePath: true,
      driveRelativeSegments: true,
      title: true,
      titleOverridden: true,
    },
  });

  if (root.sourceType === 'GDRIVE') {
    const legacyWithoutRawSegments = playlists.some(
      (playlist) =>
        parseStoredSegments(playlist.driveRelativeSegments) === null &&
        !isRecoverableLegacyDriveSegments(root, playlist),
    );
    if (legacyWithoutRawSegments) {
      throw new HttpError(
        409,
        'Sync this Google Drive folder before changing its name or course mode',
      );
    }
  }

  for (const playlist of playlists) {
    const grouping = computeGroupingForExistingPlaylist(root, playlist);
    const data = buildRecomputedPlaylistData(grouping, playlist);
    const nextRawSegments =
      root.sourceType === 'GDRIVE' && parseStoredSegments(playlist.driveRelativeSegments) === null
        ? JSON.stringify(getDriveRelativeSegments(root, playlist))
        : undefined;
    await tx.playlist.update({
      where: { id: playlist.id },
      data: {
        ...data,
        ...(nextRawSegments !== undefined
          ? { driveRelativeSegments: nextRawSegments }
          : {}),
      },
    });
  }
  await applyTopicSort(tx, root.id);
  return playlists.length;
}

/** Recomputes grouping fields + natural topic order for all playlists under a root. */
export async function recomputeRootCourseGrouping(rootId: string): Promise<number> {
  return prisma.$transaction((tx) => recomputeRootCourseGroupingInTransaction(tx, rootId));
}

/**
 * Idempotent startup backfill:
 * 1. Groups legacy playlists with courseKey === "" while preserving existing
 *    topic/course titles.
 * 2. Audits every existing playlist once to record whether its topic title or
 *    course title differs from the auto-derived grouping label, marking those
 *    as user overrides so later recomputes / Drive resyncs never clobber edits.
 * 3. Ensures natural topic order exists for every root.
 */
export async function backfillCourseGrouping(): Promise<number> {
  const roots = await prisma.rootFolder.findMany({
    select: {
      id: true,
      name: true,
      folderMode: true,
      sourceType: true,
      absPath: true,
      driveFolderId: true,
    },
  });

  let updated = 0;
  for (const root of roots) {
    const count = await prisma.$transaction(async (tx) => {
      const playlists = await tx.playlist.findMany({
        where: { rootFolderId: root.id },
        select: {
          id: true,
          folderPath: true,
          driveFolderId: true,
          courseKey: true,
          courseTitle: true,
          courseTitleOverridden: true,
          relativePath: true,
          driveRelativeSegments: true,
          title: true,
          titleOverridden: true,
        },
      });
      let rootUpdated = 0;
      for (const playlist of playlists) {
        const grouping = computeGroupingForExistingPlaylist(root, playlist);
        const existingTitle = playlist.title.trim();
        const existingCourseTitle = playlist.courseTitle.trim();
        let nextDriveSegments: string | null | undefined;
        if (
          root.sourceType === 'GDRIVE' &&
          parseStoredSegments(playlist.driveRelativeSegments) === null &&
          isRecoverableLegacyDriveSegments(root, playlist)
        ) {
          nextDriveSegments = JSON.stringify(getDriveRelativeSegments(root, playlist));
        }
        if (!playlist.courseKey) {
          const preserveTitle = existingTitle.length > 0;
          const preserveCourseTitle = existingCourseTitle.length > 0;
          await tx.playlist.update({
            where: { id: playlist.id },
            data: {
              courseKey: grouping.courseKey,
              courseTitle: preserveCourseTitle ? playlist.courseTitle : grouping.courseTitle,
              courseTitleOverridden: preserveCourseTitle
                ? playlist.courseTitleOverridden ||
                  playlist.courseTitle !== grouping.courseTitle
                : false,
              relativePath: grouping.relativePath,
              title: preserveTitle ? playlist.title : grouping.topicTitle,
              titleOverridden: preserveTitle
                ? playlist.titleOverridden || playlist.title !== grouping.topicTitle
                : false,
              ...(nextDriveSegments !== undefined
                ? { driveRelativeSegments: nextDriveSegments }
                : {}),
            },
          });
          rootUpdated += 1;
          continue;
        }

        const nextTitleOverridden =
          playlist.titleOverridden ||
          (existingTitle.length > 0 && playlist.title !== grouping.topicTitle);
        const nextCourseTitleOverridden =
          playlist.courseTitleOverridden ||
          (existingCourseTitle.length > 0 &&
            playlist.courseTitle !== grouping.courseTitle);
        if (
          nextTitleOverridden !== playlist.titleOverridden ||
          nextCourseTitleOverridden !== playlist.courseTitleOverridden ||
          nextDriveSegments !== undefined
        ) {
          await tx.playlist.update({
            where: { id: playlist.id },
            data: {
              titleOverridden: nextTitleOverridden,
              courseTitleOverridden: nextCourseTitleOverridden,
              ...(nextDriveSegments !== undefined
                ? { driveRelativeSegments: nextDriveSegments }
                : {}),
            },
          });
          rootUpdated += 1;
        }
      }
      await applyTopicSort(tx, root.id);
      return rootUpdated;
    });
    updated += count;
  }
  return updated;
}
