import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import {
  buildGoogleAuthUrl,
  consumeOAuthState,
  disconnectDriveAccount,
  getClientOrigin,
  getPublicOAuthConfig,
  handleOAuthCallback,
  listDriveAccounts,
  saveOAuthConfig,
} from '../services/gdriveAuthService.js';
import {
  browseDriveFolders,
  isDriveSyncRunning,
  triggerDriveSync,
} from '../services/gdriveSyncService.js';
import { recomputeRootCourseGroupingInTransaction } from '../utils/courseGrouping.js';
import { toRootFolderDto } from '../utils/dto.js';
import { HttpError } from '../utils/httpError.js';

export const gdriveRouter = Router();

const optionalText = (maxLength: number) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(maxLength).optional(),
  );

const configSchema = z.object({
  clientId: z.string().trim().min(1, 'clientId is required').max(500),
  clientSecret: z.string().trim().min(1, 'clientSecret is required').max(500),
});

const callbackQuerySchema = z.object({
  code: optionalText(4000),
  state: optionalText(400),
  error: optionalText(400),
});

const idParamsSchema = z.object({
  id: z.string().trim().min(1, 'Id is required'),
});

const rootIdParamsSchema = z.object({
  rootId: z.string().trim().min(1, 'Root folder id is required'),
});

const browseQuerySchema = z.object({
  mode: z.enum(['mydrive', 'shared']).optional(),
  parentId: optionalText(300),
  search: optionalText(300),
  pageToken: optionalText(4000),
  pageSize: z.coerce.number().int().min(1).max(1000).optional(),
});

const createDriveFolderSchema = z.object({
  accountId: z.string().trim().min(1, 'accountId is required'),
  driveFolderId: z.string().trim().min(1, 'driveFolderId is required').max(400),
  name: optionalText(120),
  defaultExam: optionalText(80),
  defaultSubject: optionalText(80),
  defaultTeacher: optionalText(120),
  folderMode: z.enum(['SINGLE_COURSE', 'MULTI_COURSE']).optional(),
  autoSyncIntervalMins: z.number().int().min(0).max(10_080).optional(),
});

const disconnectQuerySchema = z.object({
  removeRoots: z.preprocess((value) => {
    if (value === true || value === 'true' || value === '1') {
      return true;
    }
    if (value === false || value === 'false' || value === '0') {
      return false;
    }
    return undefined;
  }, z.boolean().optional()),
});

const durationSchema = z.object({
  durationSec: z.number().finite().positive().max(1_000_000),
});

const updateDriveFolderSchema = z.object({
  autoSyncIntervalMins: z.number().int().min(0).max(10_080),
});

const folderInclude = {
  playlists: {
    select: {
      _count: { select: { videos: true } },
    },
  },
  driveAccount: {
    select: { email: true },
  },
} satisfies Prisma.RootFolderInclude;

gdriveRouter.get('/gdrive/config', async (_req, res) => {
  res.json(await getPublicOAuthConfig());
});

gdriveRouter.put('/gdrive/config', async (req, res) => {
  const parsed = configSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid Google OAuth config',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }
  const config = await saveOAuthConfig(parsed.data.clientId, parsed.data.clientSecret);
  res.json(config);
});

gdriveRouter.get('/gdrive/auth-url', async (_req, res) => {
  const url = await buildGoogleAuthUrl();
  res.json({ url });
});

gdriveRouter.get('/gdrive/callback', async (req, res) => {
  const parsed = callbackQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Google OAuth callback query' });
    return;
  }
  const { code, state, error } = parsed.data;
  const settingsUrl = `${getClientOrigin()}/settings`;

  if (error) {
    if (state) {
      consumeOAuthState(state);
    }
    res.redirect(`${settingsUrl}?gdrive=error`);
    return;
  }
  if (!code || !state) {
    res.status(400).json({ error: 'Missing OAuth code or state' });
    return;
  }
  if (!consumeOAuthState(state)) {
    res.status(400).json({ error: 'Invalid or expired OAuth state. Start the connection again.' });
    return;
  }

  try {
    await handleOAuthCallback(code);
    res.redirect(`${settingsUrl}?gdrive=connected`);
  } catch (callbackError) {
    console.warn(
      `[gdrive] OAuth callback failed: ${
        callbackError instanceof Error ? callbackError.message : String(callbackError)
      }`,
    );
    res.redirect(`${settingsUrl}?gdrive=error`);
  }
});

gdriveRouter.get('/gdrive/accounts', async (_req, res) => {
  res.json(await listDriveAccounts());
});

gdriveRouter.delete('/gdrive/accounts/:id', async (req, res) => {
  const parsedId = idParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid Google Drive account id' });
    return;
  }
  const parsedQuery = disconnectQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({ error: 'Invalid disconnect query' });
    return;
  }
  const result = await disconnectDriveAccount(
    parsedId.data.id,
    parsedQuery.data.removeRoots === true,
  );
  res.json({
    success: true,
    id: parsedId.data.id,
    disconnected: result.disconnected,
    rootsRemoved: result.rootsRemoved,
  });
});

gdriveRouter.get('/gdrive/accounts/:id/browse', async (req, res) => {
  const parsedId = idParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid Google Drive account id' });
    return;
  }
  const parsedQuery = browseQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({
      error: 'Invalid Drive folder browse query',
      details: parsedQuery.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const result = await browseDriveFolders(parsedId.data.id, {
    mode: parsedQuery.data.mode,
    parentId: parsedQuery.data.parentId,
    search: parsedQuery.data.search,
    pageToken: parsedQuery.data.pageToken,
    pageSize: parsedQuery.data.pageSize,
  });
  res.json(result);
});

gdriveRouter.post('/gdrive/folders', async (req, res) => {
  const parsed = createDriveFolderSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid Google Drive folder payload',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const account = await prisma.googleDriveAccount.findUnique({
    where: { id: parsed.data.accountId },
  });
  if (!account) {
    throw new HttpError(404, 'Google Drive account not found');
  }
  if (!account.isConnected) {
    throw new HttpError(400, 'Google Drive account is disconnected. Reconnect Google Drive first.');
  }

  const absPath = `gdrive://${account.id}/${parsed.data.driveFolderId}`;
  let existing = await prisma.rootFolder.findUnique({ where: { absPath } });
  if (existing && !existing.isRemoved) {
    throw new HttpError(409, 'Drive folder is already registered');
  }
  const activeSameFolder = await prisma.rootFolder.findFirst({
    where: {
      sourceType: 'GDRIVE',
      isRemoved: false,
      driveFolderId: parsed.data.driveFolderId,
      ...(existing ? { id: { not: existing.id } } : {}),
    },
    select: { id: true },
  });
  if (activeSameFolder) {
    throw new HttpError(409, 'Drive folder is already registered');
  }
  if (!existing) {
    existing = await prisma.rootFolder.findFirst({
      where: {
        sourceType: 'GDRIVE',
        driveFolderId: parsed.data.driveFolderId,
        isRemoved: true,
        driveAccountId: null,
      },
    });
  }

  if (existing) {
    const restored = await prisma.$transaction(async (tx) => {
      const updated = await tx.rootFolder.update({
        where: { id: existing.id },
        data: {
          name: parsed.data.name ?? existing.name,
          absPath,
          defaultExam: parsed.data.defaultExam ?? existing.defaultExam,
          defaultSubject: parsed.data.defaultSubject ?? existing.defaultSubject,
          defaultTeacher: parsed.data.defaultTeacher ?? existing.defaultTeacher,
          folderMode: parsed.data.folderMode ?? existing.folderMode,
          autoSyncIntervalMins:
            parsed.data.autoSyncIntervalMins ?? existing.autoSyncIntervalMins,
          isOnline: true,
          isRemoved: false,
          sourceType: 'GDRIVE',
          driveAccountId: account.id,
          driveFolderId: parsed.data.driveFolderId,
        },
        include: folderInclude,
      });
      const modeChanged =
        parsed.data.folderMode !== undefined && parsed.data.folderMode !== existing.folderMode;
      const nameChanged = parsed.data.name !== undefined && parsed.data.name !== existing.name;
      if (modeChanged || nameChanged) {
        await recomputeRootCourseGroupingInTransaction(tx, updated.id);
      }
      return updated;
    });
    void triggerDriveSync(restored.id);
    res.status(201).json(toRootFolderDto(restored));
    return;
  }

  const name = parsed.data.name ?? parsed.data.driveFolderId;
  try {
    const created = await prisma.rootFolder.create({
      data: {
        name,
        absPath,
        defaultExam: parsed.data.defaultExam ?? null,
        defaultSubject: parsed.data.defaultSubject ?? null,
        defaultTeacher: parsed.data.defaultTeacher ?? 'Unknown',
        folderMode: parsed.data.folderMode ?? 'SINGLE_COURSE',
        isOnline: true,
        sourceType: 'GDRIVE',
        driveAccountId: account.id,
        driveFolderId: parsed.data.driveFolderId,
        autoSyncIntervalMins: parsed.data.autoSyncIntervalMins ?? 30,
      },
      include: folderInclude,
    });

    void triggerDriveSync(created.id);
    res.status(201).json(toRootFolderDto(created));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new HttpError(409, 'Drive folder is already registered');
    }
    throw error;
  }
});

gdriveRouter.patch('/gdrive/folders/:rootId', async (req, res) => {
  const parsedId = rootIdParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid Drive root folder id' });
    return;
  }
  const parsedBody = updateDriveFolderSchema.safeParse(req.body ?? {});
  if (!parsedBody.success) {
    res.status(400).json({
      error: 'Invalid Drive folder update',
      details: parsedBody.error.issues.map((issue) => issue.message),
    });
    return;
  }
  const root = await prisma.rootFolder.findUnique({ where: { id: parsedId.data.rootId } });
  if (!root || root.isRemoved) {
    throw new HttpError(404, 'Root folder not found');
  }
  if (root.sourceType !== 'GDRIVE') {
    throw new HttpError(400, 'Only Google Drive folders support auto-sync settings');
  }
  const updated = await prisma.rootFolder.update({
    where: { id: root.id },
    data: { autoSyncIntervalMins: parsedBody.data.autoSyncIntervalMins },
    include: folderInclude,
  });
  res.json(toRootFolderDto(updated));
});

gdriveRouter.post('/gdrive/folders/:rootId/sync', async (req, res) => {
  const parsed = rootIdParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Drive root folder id' });
    return;
  }
  const root = await prisma.rootFolder.findUnique({ where: { id: parsed.data.rootId } });
  if (!root || root.isRemoved) {
    throw new HttpError(404, 'Root folder not found');
  }
  if (root.sourceType !== 'GDRIVE') {
    throw new HttpError(400, 'Sync endpoint is only available for Google Drive root folders');
  }

  void triggerDriveSync(root.id);
  res.json({
    started: true,
    rootId: root.id,
    isScanning: isDriveSyncRunning(),
  });
});

gdriveRouter.post('/playlists/:id/sync', async (req, res) => {
  const parsed = idParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid playlist id' });
    return;
  }
  const playlist = await prisma.playlist.findUnique({
    where: { id: parsed.data.id },
    include: { rootFolder: { select: { id: true, sourceType: true, isRemoved: true } } },
  });
  if (!playlist || playlist.rootFolder.isRemoved) {
    throw new HttpError(404, 'Playlist not found');
  }
  if (playlist.sourceType !== 'GDRIVE' || playlist.rootFolder.sourceType !== 'GDRIVE') {
    throw new HttpError(400, 'Sync endpoint is only available for Google Drive playlists');
  }

  void triggerDriveSync(playlist.rootFolderId);
  res.json({
    started: true,
    playlistId: playlist.id,
    rootId: playlist.rootFolderId,
    isScanning: isDriveSyncRunning(),
  });
});

gdriveRouter.patch('/videos/:id/duration', async (req, res) => {
  const parsedId = idParamsSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid video id' });
    return;
  }
  const parsedBody = durationSchema.safeParse(req.body ?? {});
  if (!parsedBody.success) {
    res.status(400).json({
      error: 'Invalid duration payload',
      details: parsedBody.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const video = await prisma.video.findUnique({ where: { id: parsedId.data.id } });
  if (!video) {
    throw new HttpError(404, 'Video not found');
  }
  if (video.sourceType !== 'GDRIVE') {
    throw new HttpError(400, 'Duration backfill is only available for Google Drive videos');
  }

  const nextDuration = video.durationSec > 0 ? video.durationSec : parsedBody.data.durationSec;
  if (nextDuration !== video.durationSec) {
    await prisma.video.update({
      where: { id: video.id },
      data: { durationSec: nextDuration },
    });
  }
  res.json({ id: video.id, durationSec: nextDuration });
});
