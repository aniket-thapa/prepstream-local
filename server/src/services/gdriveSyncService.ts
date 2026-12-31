import fs from 'node:fs';
import path from 'node:path';
import type { GoogleDriveAccount, Playlist, RootFolder } from '@prisma/client';
import { DOCUMENT_EXTENSIONS, THUMB_DIR, VIDEO_EXTENSIONS } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import {
  cleanCourseLabel,
  computeCourseGrouping,
  hasValidStoredDriveSegments,
  sortCourseTopicsForRoot,
} from '../utils/courseGrouping.js';
import { HttpError } from '../utils/httpError.js';
import { naturalCompare } from '../utils/naturalSort.js';
import { resolveWithinRoot } from '../utils/pathSafety.js';
import { getAccessToken } from './gdriveAuthService.js';
import { thumbnailRelativePath } from './mediaService.js';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const RETRY_DELAYS_MS = [500, 1500, 3500];
const THUMBNAIL_CONCURRENCY = 3;
const AUTO_SYNC_TICK_MS = 60_000;
const DRIVE_JSON_TIMEOUT_MS = 10_000;
const DRIVE_THUMBNAIL_TIMEOUT_MS = 15_000;
const CONNECTIVITY_PROBE_TIMEOUT_MS = 4_000;
const AUTO_SYNC_OFFLINE_BACKOFF_MS = 5 * 60_000;

interface DriveListResponse {
  nextPageToken?: string;
  files?: DriveFileItem[];
}

interface DriveFolderBrowseResponse {
  nextPageToken?: string;
  files?: Array<{
    id?: string;
    name?: string;
    mimeType?: string;
    parents?: string[];
  }>;
}

interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  md5Checksum?: string;
  videoMediaMetadata?: {
    durationMillis?: string | number;
    width?: number | string;
    height?: number | string;
  };
  thumbnailLink?: string;
  parents?: string[];
}

interface DriveFolderNode {
  id: string;
  name: string;
  parentId: string | null;
  files: DriveFileItem[];
  childFolderIds: string[];
}

export interface DriveFolderBrowseItem {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  alreadyAdded: boolean;
}

export interface DriveFolderBrowseResult {
  mode: 'mydrive' | 'shared';
  parentId: string | null;
  files: DriveFolderBrowseItem[];
  nextPageToken: string | null;
}

export interface BrowseDriveFoldersOptions {
  parentId?: string;
  mode?: 'mydrive' | 'shared';
  search?: string;
  pageToken?: string;
  pageSize?: number;
}

interface DriveThumbnailJob {
  key: string;
  accountId: string;
  videoId: string;
  thumbnailLink: string;
}

type RootFolderWithAccount = RootFolder & { driveAccount: GoogleDriveAccount | null };

const thumbnailQueue: DriveThumbnailJob[] = [];
const queuedThumbnailKeys = new Set<string>();
let activeThumbnailJobs = 0;

const pendingRootIds = new Set<string>();
let pendingAll = false;
let activeRun: Promise<void> | null = null;

let autoSyncTimer: NodeJS.Timeout | null = null;
let autoTickRunning = false;
let autoSyncBackoffUntil = 0;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function discardResponseBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // Body already closed or canceled.
  }
}

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function driveVirtualPath(accountId: string, fileOrFolderId: string): string {
  return `gdrive://${accountId}/${fileOrFolderId}`;
}

function cleanLabel(raw: string): string {
  const cleaned = raw.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length > 0 ? cleaned : raw;
}

function stripExtension(fileName: string): string {
  return path.parse(fileName).name || fileName;
}

function buildDriveUrl(
  endpoint: 'files',
  params: Record<string, string | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, value);
    }
  }
  const query = search.toString();
  return `${DRIVE_API_BASE}/${endpoint}${query ? `?${query}` : ''}`;
}

async function fetchDriveJson<T>(accountId: string, url: string): Promise<T> {
  let forceRefresh = false;
  let authRetried = false;
  let retryAttempt = 0;

  while (true) {
    const token = await getAccessToken(accountId, { forceRefresh });
    forceRefresh = false;

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(DRIVE_JSON_TIMEOUT_MS),
      });
    } catch {
      if (retryAttempt < RETRY_DELAYS_MS.length) {
        await delay(RETRY_DELAYS_MS[retryAttempt] ?? 3500);
        retryAttempt += 1;
        continue;
      }
      throw new HttpError(503, 'Unable to reach Google Drive');
    }

    if (response.status === 401 && !authRetried) {
      authRetried = true;
      forceRefresh = true;
      await discardResponseBody(response);
      continue;
    }

    if (
      (response.status === 429 || response.status === 500 || response.status === 503) &&
      retryAttempt < RETRY_DELAYS_MS.length
    ) {
      await discardResponseBody(response);
      await delay(RETRY_DELAYS_MS[retryAttempt] ?? 3500);
      retryAttempt += 1;
      continue;
    }

    if (!response.ok) {
      const status = response.status;
      await discardResponseBody(response);
      throw new HttpError(
        status === 404 ? 404 : 502,
        `Google Drive request failed with status ${status}`,
      );
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new HttpError(502, 'Google Drive returned an invalid JSON response');
    }
  }
}

async function listDriveFoldersPage(
  accountId: string,
  query: string,
  pageToken: string | undefined,
  pageSize: number,
): Promise<DriveFolderBrowseResponse> {
  const url = buildDriveUrl('files', {
    q: query,
    fields: 'nextPageToken,files(id,name,mimeType,parents)',
    pageSize: String(pageSize),
    pageToken,
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  return fetchDriveJson<DriveFolderBrowseResponse>(accountId, url);
}

export async function browseDriveFolders(
  accountId: string,
  options: BrowseDriveFoldersOptions,
): Promise<DriveFolderBrowseResult> {
  const mode = options.mode ?? 'mydrive';
  const search = options.search?.trim() ?? '';
  const rawParentId = options.parentId?.trim();
  const sharedRoot = mode === 'shared' && (!rawParentId || rawParentId === 'root');
  const parentId = rawParentId || 'root';
  const pageSize = Math.min(Math.max(options.pageSize ?? 100, 1), 1000);

  const clauses = [`mimeType = '${FOLDER_MIME}'`, 'trashed = false'];
  if (search) {
    clauses.push(`name contains '${escapeDriveQuery(search)}'`);
    if (mode === 'shared') {
      clauses.push('sharedWithMe = true');
    }
  } else if (sharedRoot) {
    clauses.push('sharedWithMe = true');
  } else {
    clauses.push(`'${escapeDriveQuery(parentId)}' in parents`);
  }

  const response = await listDriveFoldersPage(
    accountId,
    clauses.join(' and '),
    options.pageToken,
    pageSize,
  );

  const files: Array<{ id: string; name: string; mimeType?: string; parents?: string[] }> = [];
  for (const file of response.files ?? []) {
    if (file.id && file.name) {
      files.push({
        id: file.id,
        name: file.name,
        mimeType: file.mimeType,
        parents: file.parents,
      });
    }
  }
  const ids = files.map((file) => file.id);
  const registered =
    ids.length > 0
      ? await prisma.rootFolder.findMany({
          where: {
            sourceType: 'GDRIVE',
            driveAccountId: accountId,
            driveFolderId: { in: ids },
            isRemoved: false,
          },
          select: { driveFolderId: true },
        })
      : [];
  const addedIds = new Set(
    registered.map((root) => root.driveFolderId).filter((id): id is string => Boolean(id)),
  );

  return {
    mode,
    parentId: search ? null : parentId,
    files: files.map((file) => ({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType ?? FOLDER_MIME,
      parents: file.parents ?? [],
      alreadyAdded: addedIds.has(file.id),
    })),
    nextPageToken: response.nextPageToken ?? null,
  };
}

async function listAllChildren(accountId: string, folderId: string): Promise<DriveFileItem[]> {
  const all: DriveFileItem[] = [];
  let pageToken: string | undefined;
  const query = `'${escapeDriveQuery(folderId)}' in parents and trashed = false`;

  do {
    const url = buildDriveUrl('files', {
      q: query,
      fields:
        'nextPageToken,files(id,name,mimeType,size,md5Checksum,videoMediaMetadata(durationMillis,width,height),thumbnailLink,parents)',
      pageSize: '1000',
      pageToken,
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    const response = await fetchDriveJson<DriveListResponse>(accountId, url);
    for (const file of response.files ?? []) {
      if (file.id && file.name) {
        all.push(file);
      }
    }
    pageToken = response.nextPageToken;
  } while (pageToken);

  return all;
}

function isVideoDriveFile(file: DriveFileItem): boolean {
  if (file.mimeType === FOLDER_MIME) {
    return false;
  }
  const ext = path.extname(file.name).toLowerCase();
  return VIDEO_EXTENSIONS.has(ext) || file.mimeType.startsWith('video/');
}

function isDocumentDriveFile(file: DriveFileItem): boolean {
  if (file.mimeType === FOLDER_MIME || isVideoDriveFile(file)) {
    return false;
  }
  const ext = path.extname(file.name).toLowerCase();
  const mime = file.mimeType.toLowerCase();
  return (
    DOCUMENT_EXTENSIONS.has(ext) ||
    mime === 'application/pdf' ||
    mime.startsWith('image/') ||
    mime === 'text/plain'
  );
}

function documentTypeForDriveFile(file: DriveFileItem): 'pdf' | 'image' | 'txt' {
  const ext = path.extname(file.name).toLowerCase();
  const mime = file.mimeType.toLowerCase();
  if (ext === '.pdf' || mime === 'application/pdf') {
    return 'pdf';
  }
  if (ext === '.txt' || mime === 'text/plain') {
    return 'txt';
  }
  return 'image';
}

function containerFormatForDriveFile(file: DriveFileItem): string {
  const ext = path.extname(file.name).replace(/^\./, '').toLowerCase();
  if (ext) {
    return ext;
  }
  const mime = file.mimeType.toLowerCase();
  const map: Record<string, string> = {
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'video/x-m4v': 'm4v',
    'video/x-matroska': 'mkv',
    'video/x-msvideo': 'avi',
    'video/mp2t': 'ts',
  };
  return map[mime] ?? 'unknown';
}

function isDriveBrowserCompatible(file: DriveFileItem): boolean {
  const ext = path.extname(file.name).toLowerCase();
  const mime = file.mimeType.toLowerCase();
  if (['.mp4', '.m4v', '.webm', '.mov'].includes(ext)) {
    return true;
  }
  if (['.mkv', '.avi', '.ts'].includes(ext)) {
    return false;
  }
  if (
    mime === 'video/mp4' ||
    mime === 'video/webm' ||
    mime === 'video/quicktime' ||
    mime === 'video/x-m4v'
  ) {
    return true;
  }
  return false;
}

function parseDriveDurationSec(file: DriveFileItem): number {
  const raw = file.videoMediaMetadata?.durationMillis;
  if (raw === undefined || raw === null) {
    return 0;
  }
  const numeric = Number(raw);
  return Number.isFinite(numeric) && numeric > 0 ? numeric / 1000 : 0;
}

function parseDriveDimension(value: unknown): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? Math.round(numeric) : null;
}

function parseDriveSize(file: DriveFileItem): { bigint: bigint; hashSuffix: string } {
  const raw = file.size ?? '0';
  const numeric = Number(raw);
  const safeNumber = Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : 0;
  return { bigint: BigInt(safeNumber), hashSuffix: raw };
}

function hashForDriveFile(file: DriveFileItem, hashSuffix: string): string {
  const md5 = file.md5Checksum?.trim();
  if (md5) {
    return md5;
  }
  return `gdrive:${file.id}:${hashSuffix}`;
}

function driveThumbnailDestination(videoId: string): string | null {
  return resolveWithinRoot(THUMB_DIR, `${videoId}.jpg`);
}

function upgradeDriveThumbnailUrl(link: string): string {
  if (/=s\d+/.test(link)) {
    return link.replace(/=s\d+/, '=s480');
  }
  if (!link.includes('?')) {
    return `${link}=s480`;
  }
  return link;
}

async function downloadDriveThumbnail(job: DriveThumbnailJob): Promise<void> {
  const destination = driveThumbnailDestination(job.videoId);
  if (!destination || fs.existsSync(destination)) {
    return;
  }

  const url = upgradeDriveThumbnailUrl(job.thumbnailLink);
  let token = await getAccessToken(job.accountId);
  let response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(DRIVE_THUMBNAIL_TIMEOUT_MS),
  });
  if (response.status === 401) {
    await discardResponseBody(response);
    token = await getAccessToken(job.accountId, { forceRefresh: true });
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(DRIVE_THUMBNAIL_TIMEOUT_MS),
    });
  }
  if (!response.ok) {
    const status = response.status;
    await discardResponseBody(response);
    throw new Error(`status ${status}`);
  }
  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  if (contentType && !contentType.startsWith('image/')) {
    await discardResponseBody(response);
    throw new Error(`unexpected content type ${contentType}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength === 0) {
    throw new Error('empty thumbnail response');
  }
  await fs.promises.mkdir(THUMB_DIR, { recursive: true });
  const tempPath = `${destination}.tmp-${process.pid}-${Date.now()}-${Math.random()
    .toString(16)
    .slice(2)}`;
  try {
    await fs.promises.writeFile(tempPath, buffer);
    await fs.promises.rename(tempPath, destination);
  } catch (error) {
    await fs.promises.rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

function pumpDriveThumbnailQueue(): void {
  while (activeThumbnailJobs < THUMBNAIL_CONCURRENCY && thumbnailQueue.length > 0) {
    const job = thumbnailQueue.shift();
    if (!job) {
      return;
    }
    activeThumbnailJobs += 1;
    void downloadDriveThumbnail(job)
      .catch((error: unknown) => {
        console.warn(
          `[gdrive-sync] thumbnail download failed for ${job.videoId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      })
      .finally(() => {
        activeThumbnailJobs -= 1;
        queuedThumbnailKeys.delete(job.key);
        pumpDriveThumbnailQueue();
      });
  }
}

function enqueueDriveThumbnail(accountId: string, videoId: string, thumbnailLink: string): void {
  const destination = driveThumbnailDestination(videoId);
  if (!destination || fs.existsSync(destination)) {
    return;
  }
  const key = `${accountId}:${videoId}`;
  if (queuedThumbnailKeys.has(key)) {
    return;
  }
  queuedThumbnailKeys.add(key);
  thumbnailQueue.push({ key, accountId, videoId, thumbnailLink });
  pumpDriveThumbnailQueue();
}

function getRelativeFolderSegments(
  folderId: string,
  folders: Map<string, DriveFolderNode>,
  rootFolderId: string,
): string[] {
  if (folderId === rootFolderId) {
    return [];
  }
  const segments: string[] = [];
  let current: string | null = folderId;
  let guard = 0;
  while (current && current !== rootFolderId && guard < 2000) {
    const node = folders.get(current);
    if (!node) {
      break;
    }
    segments.unshift(node.name);
    current = node.parentId;
    guard += 1;
  }
  return segments;
}

function inferDrivePlaylistMetadata(
  root: RootFolder,
  node: DriveFolderNode,
  folders: Map<string, DriveFolderNode>,
) {
  let examTag = root.defaultExam ?? 'General';
  let subject = root.defaultSubject ?? 'Uncategorized';
  const segments = getRelativeFolderSegments(node.id, folders, root.driveFolderId ?? node.id);
  if (segments.length >= 2) {
    if (!root.defaultExam) {
      examTag = cleanLabel(segments[0] ?? '') || examTag;
    }
    if (!root.defaultSubject) {
      subject = cleanLabel(segments[segments.length - 2] ?? '') || subject;
    }
  }
  return { examTag, subject };
}

async function ensureDrivePlaylist(
  root: RootFolder,
  node: DriveFolderNode,
  folders: Map<string, DriveFolderNode>,
): Promise<Playlist | null> {
  const accountId = root.driveAccountId ?? '';
  const folderPath = driveVirtualPath(accountId, node.id);
  const segments = getRelativeFolderSegments(node.id, folders, root.driveFolderId ?? node.id);
  const grouping = computeCourseGrouping(root, segments);
  const storedSegments = JSON.stringify(segments);
  let existing = await prisma.playlist.findUnique({ where: { folderPath } });
  if (!existing) {
    existing = await prisma.playlist.findFirst({
      where: {
        rootFolderId: root.id,
        driveFolderId: node.id,
      },
    });
  }
  if (existing) {
    if (existing.rootFolderId !== root.id) {
      console.warn(
        `[gdrive-sync] Skipping folder ${node.id}: playlist ${existing.id} belongs to another registered root`,
      );
      return null;
    }
    const hadStoredSegments = hasValidStoredDriveSegments(existing.driveRelativeSegments);
    const legacyInnerSegments = existing.relativePath.split(' / ').filter(Boolean);
    const legacyLastInner = legacyInnerSegments[legacyInnerSegments.length - 1];
    const legacyTopicTitle = legacyLastInner
      ? cleanCourseLabel(legacyLastInner)
      : 'Overview / General';
    const legacyTopicEdited =
      !hadStoredSegments &&
      existing.title.trim().length > 0 &&
      existing.title !== legacyTopicTitle;
    const legacyCourseEdited =
      !hadStoredSegments &&
      existing.courseTitle.trim().length > 0 &&
      existing.courseTitle !== grouping.courseTitle;
    const nextTitleOverridden = existing.titleOverridden || legacyTopicEdited;
    const nextCourseTitleOverridden =
      existing.courseTitleOverridden || legacyCourseEdited;
    const preserveTitle =
      nextTitleOverridden && existing.title.trim().length > 0;
    const preserveCourseTitle =
      nextCourseTitleOverridden && existing.courseTitle.trim().length > 0;
    const nextCourseTitle = preserveCourseTitle
      ? existing.courseTitle
      : grouping.courseTitle;
    const needsGroupingUpdate =
      existing.folderPath !== folderPath ||
      existing.courseKey !== grouping.courseKey ||
      !nextCourseTitle.trim() ||
      existing.courseTitle !== nextCourseTitle ||
      existing.relativePath !== grouping.relativePath ||
      existing.driveRelativeSegments !== storedSegments ||
      existing.titleOverridden !== nextTitleOverridden ||
      existing.courseTitleOverridden !== nextCourseTitleOverridden;
    const nextTitle = preserveTitle ? existing.title : grouping.topicTitle;
    if (
      !existing.isOnline ||
      existing.sourceType !== 'GDRIVE' ||
      existing.driveFolderId !== node.id ||
      needsGroupingUpdate ||
      nextTitle !== existing.title
    ) {
      return prisma.playlist.update({
        where: { id: existing.id },
        data: {
          isOnline: true,
          sourceType: 'GDRIVE',
          driveFolderId: node.id,
          folderPath,
          courseKey: grouping.courseKey,
          courseTitle: nextCourseTitle,
          courseTitleOverridden: nextCourseTitleOverridden,
          relativePath: grouping.relativePath,
          driveRelativeSegments: storedSegments,
          title: nextTitle,
          titleOverridden: nextTitleOverridden,
        },
      });
    }
    return existing;
  }

  const metadata = inferDrivePlaylistMetadata(root, node, folders);
  return prisma.playlist.create({
    data: {
      rootFolderId: root.id,
      folderPath,
      title: grouping.topicTitle,
      examTag: metadata.examTag,
      subject: metadata.subject,
      teacher: root.defaultTeacher?.trim() || 'Unknown',
      isOnline: true,
      sourceType: 'GDRIVE',
      driveFolderId: node.id,
      courseKey: grouping.courseKey,
      courseTitle: grouping.courseTitle,
      relativePath: grouping.relativePath,
      driveRelativeSegments: storedSegments,
    },
  });
}

function findOwnerPlaylistFolder(
  folderId: string,
  folders: Map<string, DriveFolderNode>,
  playlistFolderIds: Set<string>,
): string | null {
  let current: string | null = folderId;
  let guard = 0;
  while (current && guard < 2000) {
    if (playlistFolderIds.has(current)) {
      return current;
    }
    const node = folders.get(current);
    if (!node) {
      return null;
    }
    current = node.parentId;
    guard += 1;
  }
  return null;
}

async function upsertDriveVideo(params: {
  root: RootFolder;
  playlist: Playlist;
  file: DriveFileItem;
  sortOrder: number;
  seenDriveFileIds: Set<string>;
}): Promise<void> {
  const { root, playlist, file, sortOrder, seenDriveFileIds } = params;
  const accountId = root.driveAccountId;
  if (!accountId) {
    return;
  }

  const filePath = driveVirtualPath(accountId, file.id);
  const { bigint: fileSizeBytes, hashSuffix } = parseDriveSize(file);
  const fileHash = hashForDriveFile(file, hashSuffix);
  const fileName = file.name;
  const title = stripExtension(fileName);
  const containerFormat = containerFormatForDriveFile(file);
  const compatible = isDriveBrowserCompatible(file);
  const parsedDurationSec = parseDriveDurationSec(file);
  const width = parseDriveDimension(file.videoMediaMetadata?.width);
  const height = parseDriveDimension(file.videoMediaMetadata?.height);

  let existing = await prisma.video.findUnique({ where: { driveFileId: file.id } });
  if (!existing) {
    existing = await prisma.video.findUnique({ where: { filePath } });
  }

  if (existing) {
    const updated = await prisma.video.update({
      where: { id: existing.id },
      data: {
        playlistId: playlist.id,
        title,
        fileName,
        filePath,
        fileHash,
        fileSizeBytes,
        durationSec: parsedDurationSec > 0 ? parsedDurationSec : existing.durationSec,
        width: width ?? existing.width,
        height: height ?? existing.height,
        containerFormat,
        isBrowserCompatible: compatible,
        sortOrder,
        isMissing: false,
        sourceType: 'GDRIVE',
        driveAccountId: accountId,
        driveFileId: file.id,
        mimeType: file.mimeType,
      },
    });

    if (file.thumbnailLink) {
      const rel = thumbnailRelativePath(updated.id);
      if (updated.thumbnailPath !== rel) {
        await prisma.video.update({
          where: { id: updated.id },
          data: { thumbnailPath: rel },
        });
      }
      enqueueDriveThumbnail(accountId, updated.id, file.thumbnailLink);
    }
    seenDriveFileIds.add(file.id);
    return;
  }

  const created = await prisma.video.create({
    data: {
      playlistId: playlist.id,
      title,
      fileName,
      filePath,
      fileHash,
      fileSizeBytes,
      durationSec: parsedDurationSec,
      width,
      height,
      videoCodec: null,
      audioCodec: null,
      containerFormat,
      isBrowserCompatible: compatible,
      sortOrder,
      isMissing: false,
      sourceType: 'GDRIVE',
      driveAccountId: accountId,
      driveFileId: file.id,
      mimeType: file.mimeType,
    },
  });

  if (file.thumbnailLink) {
    const rel = thumbnailRelativePath(created.id);
    await prisma.video.update({
      where: { id: created.id },
      data: { thumbnailPath: rel },
    });
    enqueueDriveThumbnail(accountId, created.id, file.thumbnailLink);
  }
  seenDriveFileIds.add(file.id);
}

async function upsertDriveDocument(params: {
  root: RootFolder;
  playlist: Playlist;
  file: DriveFileItem;
  seenDriveFileIds: Set<string>;
}): Promise<void> {
  const { root, playlist, file, seenDriveFileIds } = params;
  const accountId = root.driveAccountId;
  if (!accountId) {
    return;
  }

  const filePath = driveVirtualPath(accountId, file.id);
  const { bigint: fileSizeBytes } = parseDriveSize(file);
  const fileName = file.name;
  const title = stripExtension(fileName);
  const fileType = documentTypeForDriveFile(file);

  let existing = await prisma.studyDocument.findUnique({ where: { driveFileId: file.id } });
  if (!existing) {
    existing = await prisma.studyDocument.findUnique({ where: { filePath } });
  }

  if (existing) {
    await prisma.studyDocument.update({
      where: { id: existing.id },
      data: {
        playlistId: playlist.id,
        title,
        fileName,
        filePath,
        fileSizeBytes,
        fileType,
        isMissing: false,
        sourceType: 'GDRIVE',
        driveAccountId: accountId,
        driveFileId: file.id,
        mimeType: file.mimeType,
      },
    });
  } else {
    await prisma.studyDocument.create({
      data: {
        playlistId: playlist.id,
        title,
        fileName,
        filePath,
        fileSizeBytes,
        fileType,
        isMissing: false,
        sourceType: 'GDRIVE',
        driveAccountId: accountId,
        driveFileId: file.id,
        mimeType: file.mimeType,
      },
    });
  }
  seenDriveFileIds.add(file.id);
}

async function markDriveRootOffline(rootId: string): Promise<void> {
  await prisma.rootFolder
    .updateMany({ where: { id: rootId }, data: { isOnline: false } })
    .catch(() => undefined);
  await prisma.playlist
    .updateMany({ where: { rootFolderId: rootId }, data: { isOnline: false } })
    .catch(() => undefined);
}

async function performDriveSync(root: RootFolderWithAccount): Promise<void> {
  const accountId = root.driveAccountId;
  const rootDriveFolderId = root.driveFolderId;
  if (!accountId || !rootDriveFolderId) {
    await markDriveRootOffline(root.id);
    return;
  }
  if (!root.driveAccount || !root.driveAccount.isConnected) {
    await markDriveRootOffline(root.id);
    return;
  }

  // Walk strictly inside the registered Drive folder subtree.
  const folders = new Map<string, DriveFolderNode>();
  const rootNode: DriveFolderNode = {
    id: rootDriveFolderId,
    name: root.name,
    parentId: null,
    files: [],
    childFolderIds: [],
  };
  folders.set(rootNode.id, rootNode);

  const otherDriveRoots = await prisma.rootFolder.findMany({
    where: {
      sourceType: 'GDRIVE',
      isRemoved: false,
      id: { not: root.id },
      driveFolderId: { not: null },
    },
    select: { driveFolderId: true },
  });
  const nestedDriveRootIds = new Set(
    otherDriveRoots
      .map((item) => item.driveFolderId)
      .filter((value): value is string => Boolean(value)),
  );
  const queue: string[] = [rootDriveFolderId];
  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId) {
      continue;
    }
    const node = folders.get(currentId);
    if (!node) {
      continue;
    }
    const children = await listAllChildren(accountId, currentId);
    for (const file of children) {
      if (file.mimeType === FOLDER_MIME) {
        if (nestedDriveRootIds.has(file.id)) {
          continue;
        }
        if (!folders.has(file.id)) {
          const child: DriveFolderNode = {
            id: file.id,
            name: file.name,
            parentId: currentId,
            files: [],
            childFolderIds: [],
          };
          folders.set(file.id, child);
          node.childFolderIds.push(file.id);
          queue.push(file.id);
        }
      } else {
        node.files.push(file);
      }
    }
  }

  // Any folder in the selected subtree that directly contains video files is a playlist.
  const playlistFolderNodes = new Map<string, DriveFolderNode>();
  for (const node of folders.values()) {
    if (node.files.some(isVideoDriveFile)) {
      playlistFolderNodes.set(node.id, node);
    }
  }
  const playlistFolderIds = new Set(playlistFolderNodes.keys());

  const seenVideoDriveIds = new Set<string>();
  const seenDocDriveIds = new Set<string>();
  const scannedPlaylistFolderIds = new Set<string>();
  const playlistsByFolderId = new Map<string, Playlist>();

  for (const [folderId, node] of playlistFolderNodes) {
    const playlist = await ensureDrivePlaylist(root, node, folders);
    if (!playlist) {
      continue;
    }
    playlistsByFolderId.set(folderId, playlist);
    scannedPlaylistFolderIds.add(folderId);

    const videos = node.files.filter(isVideoDriveFile).sort((a, b) => naturalCompare(a.name, b.name));
    for (let index = 0; index < videos.length; index += 1) {
      const file = videos[index];
      if (!file) {
        continue;
      }
      await upsertDriveVideo({
        root,
        playlist,
        file,
        sortOrder: index,
        seenDriveFileIds: seenVideoDriveIds,
      });
    }
  }

  const docsByOwnerFolder = new Map<string, DriveFileItem[]>();
  for (const node of folders.values()) {
    for (const file of node.files) {
      if (!isDocumentDriveFile(file)) {
        continue;
      }
      const ownerFolderId = findOwnerPlaylistFolder(node.id, folders, playlistFolderIds);
      if (!ownerFolderId) {
        continue;
      }
      const list = docsByOwnerFolder.get(ownerFolderId) ?? [];
      list.push(file);
      docsByOwnerFolder.set(ownerFolderId, list);
    }
  }

  for (const [ownerFolderId, docs] of docsByOwnerFolder) {
    const playlist = playlistsByFolderId.get(ownerFolderId);
    if (!playlist) {
      continue;
    }
    const sortedDocs = [...docs].sort((a, b) => naturalCompare(a.name, b.name));
    for (const file of sortedDocs) {
      await upsertDriveDocument({
        root,
        playlist,
        file,
        seenDriveFileIds: seenDocDriveIds,
      });
    }
  }

  // Missing sweeps only run after a full successful traversal; records are soft-flagged.
  const existingVideos = await prisma.video.findMany({
    where: { playlist: { rootFolderId: root.id } },
    select: { id: true, driveFileId: true, isMissing: true },
  });
  for (const video of existingVideos) {
    if (
      video.driveFileId &&
      !seenVideoDriveIds.has(video.driveFileId) &&
      !video.isMissing
    ) {
      await prisma.video.update({
        where: { id: video.id },
        data: { isMissing: true },
      });
    }
  }

  const existingDocs = await prisma.studyDocument.findMany({
    where: { playlist: { rootFolderId: root.id } },
    select: { id: true, driveFileId: true, isMissing: true },
  });
  for (const doc of existingDocs) {
    if (doc.driveFileId && !seenDocDriveIds.has(doc.driveFileId) && !doc.isMissing) {
      await prisma.studyDocument.update({
        where: { id: doc.id },
        data: { isMissing: true },
      });
    }
  }

  const existingPlaylists = await prisma.playlist.findMany({
    where: { rootFolderId: root.id },
    select: { id: true, driveFolderId: true, isOnline: true },
  });
  for (const playlist of existingPlaylists) {
    if (
      playlist.driveFolderId &&
      !scannedPlaylistFolderIds.has(playlist.driveFolderId) &&
      playlist.isOnline
    ) {
      await prisma.playlist.update({
        where: { id: playlist.id },
        data: { isOnline: false },
      });
    }
  }

  await sortCourseTopicsForRoot(root.id);

  await prisma.rootFolder.update({
    where: { id: root.id },
    data: { isOnline: true, lastScannedAt: new Date() },
  });
}

async function syncDriveRootSafe(rootId: string): Promise<void> {
  const root = await prisma.rootFolder.findUnique({
    where: { id: rootId },
    include: { driveAccount: true },
  });
  if (!root || root.sourceType !== 'GDRIVE' || root.isRemoved) {
    return;
  }

  try {
    await performDriveSync(root);
  } catch (error) {
    await markDriveRootOffline(root.id);
    console.warn(
      `[gdrive-sync] sync failed for root ${root.id}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

async function drainDriveQueue(): Promise<void> {
  while (pendingAll || pendingRootIds.size > 0) {
    const runAll = pendingAll;
    const ids = [...pendingRootIds];
    pendingAll = false;
    pendingRootIds.clear();

    let roots: Array<{ id: string }>;
    if (runAll) {
      roots = await prisma.rootFolder.findMany({
        where: { sourceType: 'GDRIVE', isRemoved: false },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
    } else if (ids.length > 0) {
      roots = await prisma.rootFolder.findMany({
        where: { id: { in: ids }, sourceType: 'GDRIVE', isRemoved: false },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
    } else {
      continue;
    }

    for (const root of roots) {
      await syncDriveRootSafe(root.id);
    }
  }
}

/** Queues a Drive-only sync for one root, or all GDRIVE roots when omitted. */
export function triggerDriveSync(rootId?: string): Promise<void> {
  if (rootId) {
    pendingRootIds.add(rootId);
  } else {
    pendingAll = true;
  }

  if (!activeRun) {
    activeRun = drainDriveQueue()
      .catch((error: unknown) => {
        console.error('[gdrive-sync] Queue failed:', error);
      })
      .finally(() => {
        activeRun = null;
        if (pendingAll || pendingRootIds.size > 0) {
          void triggerDriveSync();
        }
      });
  }
  return activeRun;
}

export function isDriveSyncRunning(): boolean {
  return activeRun !== null || pendingAll || pendingRootIds.size > 0;
}

async function hasNetworkConnectivity(): Promise<boolean> {
  try {
    const response = await fetch(`${DRIVE_API_BASE}/files?pageSize=1&fields=files(id)`, {
      signal: AbortSignal.timeout(CONNECTIVITY_PROBE_TIMEOUT_MS),
    });
    await discardResponseBody(response);
    return true;
  } catch {
    return false;
  }
}

async function runAutoSyncTick(): Promise<void> {
  if (autoTickRunning || isDriveSyncRunning()) {
    return;
  }
  autoTickRunning = true;
  try {
    const roots = await prisma.rootFolder.findMany({
      where: {
        sourceType: 'GDRIVE',
        autoSyncIntervalMins: { gt: 0 },
        isRemoved: false,
      },
      include: { driveAccount: { select: { isConnected: true } } },
    });

    const now = Date.now();
    const dueRoots = roots.filter((root) => {
      if (!root.driveFolderId || !root.driveAccount?.isConnected) {
        return false;
      }
      if (!root.lastScannedAt) {
        return true;
      }
      return now - root.lastScannedAt.getTime() >= root.autoSyncIntervalMins * 60_000;
    });

    if (dueRoots.length === 0) {
      return;
    }
    if (Date.now() < autoSyncBackoffUntil) {
      return;
    }
    if (!(await hasNetworkConnectivity())) {
      autoSyncBackoffUntil = Date.now() + AUTO_SYNC_OFFLINE_BACKOFF_MS;
      return;
    }
    autoSyncBackoffUntil = 0;

    for (const root of dueRoots) {
      void triggerDriveSync(root.id);
    }
  } catch (error) {
    console.warn(
      `[gdrive-sync] auto-sync tick failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  } finally {
    autoTickRunning = false;
  }
}

/** Starts the lightweight auto-sync timer that checks due Drive roots. */
export function startGdriveAutoSync(): void {
  if (autoSyncTimer) {
    return;
  }
  void runAutoSyncTick();
  autoSyncTimer = setInterval(() => {
    void runAutoSyncTick();
  }, AUTO_SYNC_TICK_MS);
  autoSyncTimer.unref?.();
}

export function stopGdriveAutoSync(): void {
  if (autoSyncTimer) {
    clearInterval(autoSyncTimer);
    autoSyncTimer = null;
  }
}
