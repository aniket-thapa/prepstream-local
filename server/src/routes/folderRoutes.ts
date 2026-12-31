import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { isDriveSyncRunning, triggerDriveSync } from '../services/gdriveSyncService.js';
import { getSyncStatus, triggerSync } from '../services/syncService.js';
import { refreshWatchers } from '../services/watcherService.js';
import { recomputeRootCourseGroupingInTransaction } from '../utils/courseGrouping.js';
import { toRootFolderDto } from '../utils/dto.js';
import { HttpError } from '../utils/httpError.js';

export const folderRouter = Router();

const optionalText = (maxLength: number) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(maxLength).optional(),
  );

const folderModeSchema = z.enum(['SINGLE_COURSE', 'MULTI_COURSE']);

const createFolderSchema = z.object({
  absPath: z.string().trim().min(1, 'absPath is required'),
  name: optionalText(120),
  defaultExam: optionalText(80),
  defaultSubject: optionalText(80),
  defaultTeacher: optionalText(120),
  folderMode: folderModeSchema.optional(),
});

const updateFolderSchema = z
  .object({
    name: z.string().trim().min(1, 'Name cannot be empty').max(120).optional(),
    folderMode: folderModeSchema.optional(),
    defaultExam: z.string().trim().max(80).nullable().optional(),
    defaultSubject: z.string().trim().max(80).nullable().optional(),
    defaultTeacher: z.string().trim().min(1, 'Teacher cannot be empty').max(120).optional(),
    autoSyncIntervalMins: z.number().int().min(0).max(10_080).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

const folderIdSchema = z.object({
  id: z.string().trim().min(1, 'Folder id is required'),
});

const rescanSchema = z
  .object({
    folderId: optionalText(120),
  })
  .optional();

function isNestedPath(parent: string, candidate: string): boolean {
  const relative = path.relative(parent, candidate);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

async function assertNoLocalRootOverlap(absPath: string, excludeId?: string): Promise<void> {
  const activeRoots = await prisma.rootFolder.findMany({
    where: {
      sourceType: 'LOCAL',
      isRemoved: false,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { absPath: true },
  });
  for (const root of activeRoots) {
    const rootPath = path.resolve(root.absPath);
    if (isNestedPath(rootPath, absPath) || isNestedPath(absPath, rootPath)) {
      throw new HttpError(409, 'Folder overlaps an already registered folder');
    }
  }
}

folderRouter.get('/folders', async (_req, res) => {
  const folders = await prisma.rootFolder.findMany({
    where: { isRemoved: false },
    orderBy: { createdAt: 'asc' },
    include: {
      playlists: {
        select: {
          _count: { select: { videos: true } },
        },
      },
      driveAccount: {
        select: { email: true },
      },
    },
  });

  res.json(folders.map(toRootFolderDto));
});

folderRouter.get('/folders/sync-status', (_req, res) => {
  res.json({ ...getSyncStatus(), isDriveSyncing: isDriveSyncRunning() });
});

folderRouter.post('/folders/rescan', async (req, res) => {
  const parsed = rescanSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid rescan payload',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const folderId = parsed.data?.folderId;
  if (folderId) {
    const folder = await prisma.rootFolder.findUnique({ where: { id: folderId } });
    if (!folder || folder.isRemoved) {
      throw new HttpError(404, 'Folder not found');
    }
    if (folder.sourceType === 'GDRIVE') {
      void triggerDriveSync(folder.id);
      res.json({
        started: true,
        folderId: folder.id,
        sourceType: 'GDRIVE',
        status: { ...getSyncStatus(), isDriveSyncing: isDriveSyncRunning() },
      });
      return;
    }
    void triggerSync(folderId).then(() => refreshWatchers());
    res.json({
      started: true,
      folderId,
      sourceType: 'LOCAL',
      status: getSyncStatus(),
    });
    return;
  }

  void triggerSync().then(() => refreshWatchers());
  void triggerDriveSync();
  res.json({
    started: true,
    folderId: null,
    status: getSyncStatus(),
  });
});

folderRouter.post('/folders', async (req, res) => {
  const parsed = createFolderSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid folder payload',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const rawAbsPath = parsed.data.absPath;
  if (!path.isAbsolute(rawAbsPath)) {
    throw new HttpError(400, 'absPath must be an absolute filesystem path');
  }

  const absPath = path.resolve(rawAbsPath);

  let stats: fs.Stats;
  try {
    stats = await fs.promises.stat(absPath);
  } catch {
    throw new HttpError(400, 'Folder does not exist on disk');
  }

  if (!stats.isDirectory()) {
    throw new HttpError(400, 'Registered path must be a directory');
  }

  const existing = await prisma.rootFolder.findUnique({ where: { absPath } });
  if (existing && !existing.isRemoved) {
    throw new HttpError(409, 'Folder is already registered');
  }
  await assertNoLocalRootOverlap(absPath, existing?.id);

  if (existing) {
    const restored = await prisma.$transaction(async (tx) => {
      const updated = await tx.rootFolder.update({
        where: { id: existing.id },
        data: {
          name: parsed.data.name ?? existing.name,
          defaultExam: parsed.data.defaultExam ?? existing.defaultExam,
          defaultSubject: parsed.data.defaultSubject ?? existing.defaultSubject,
          defaultTeacher: parsed.data.defaultTeacher ?? existing.defaultTeacher,
          folderMode: parsed.data.folderMode ?? existing.folderMode,
          isOnline: true,
          isRemoved: false,
        },
        include: {
          playlists: {
            select: {
              _count: { select: { videos: true } },
            },
          },
        },
      });
      const modeChanged =
        parsed.data.folderMode !== undefined && parsed.data.folderMode !== existing.folderMode;
      const nameChanged = parsed.data.name !== undefined && parsed.data.name !== existing.name;
      if (modeChanged || nameChanged) {
        await recomputeRootCourseGroupingInTransaction(tx, updated.id);
      }
      return updated;
    });
    triggerSync(restored.id);
    void refreshWatchers();
    res.status(201).json(toRootFolderDto(restored));
    return;
  }

  const fallbackName = path.basename(absPath) || absPath;
  const name = parsed.data.name ?? fallbackName.replace(/_/g, ' ');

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
        sourceType: 'LOCAL',
      },
      include: {
        playlists: {
          select: {
            _count: { select: { videos: true } },
          },
        },
      },
    });

    triggerSync(created.id);
    void refreshWatchers();
    res.status(201).json(toRootFolderDto(created));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new HttpError(409, 'Folder is already registered');
    }
    throw error;
  }
});

folderRouter.patch('/folders/:id', async (req, res) => {
  const parsedId = folderIdSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({
      error: 'Invalid folder id',
      details: parsedId.error.issues.map((issue) => issue.message),
    });
    return;
  }
  const parsed = updateFolderSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid folder update',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const existing = await prisma.rootFolder.findUnique({
    where: { id: parsedId.data.id },
  });
  if (!existing || existing.isRemoved) {
    throw new HttpError(404, 'Folder not found');
  }

  const data: Prisma.RootFolderUpdateInput = {};
  if (parsed.data.name !== undefined) data.name = parsed.data.name;
  if (parsed.data.folderMode !== undefined) data.folderMode = parsed.data.folderMode;
  if (parsed.data.defaultExam !== undefined) data.defaultExam = parsed.data.defaultExam;
  if (parsed.data.defaultSubject !== undefined) data.defaultSubject = parsed.data.defaultSubject;
  if (parsed.data.defaultTeacher !== undefined) data.defaultTeacher = parsed.data.defaultTeacher;
  if (parsed.data.autoSyncIntervalMins !== undefined) {
    data.autoSyncIntervalMins = parsed.data.autoSyncIntervalMins;
  }

  const groupingChanged =
    (parsed.data.folderMode !== undefined && parsed.data.folderMode !== existing.folderMode) ||
    (parsed.data.name !== undefined && parsed.data.name !== existing.name);
  const updated = await prisma.$transaction(async (tx) => {
    const updatedRoot = await tx.rootFolder.update({
      where: { id: existing.id },
      data,
      include: {
        playlists: {
          select: {
            _count: { select: { videos: true } },
          },
        },
        driveAccount: {
          select: { email: true },
        },
      },
    });
    if (groupingChanged) {
      await recomputeRootCourseGroupingInTransaction(tx, updatedRoot.id);
    }
    return updatedRoot;
  });

  res.json(toRootFolderDto(updated));
});

folderRouter.delete('/folders/:id', async (req, res) => {
  const parsed = folderIdSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid folder id',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const folder = await prisma.rootFolder.findUnique({ where: { id: parsed.data.id } });
  if (!folder || folder.isRemoved) {
    throw new HttpError(404, 'Folder not found');
  }

  // Unregistering hides the folder and preserves progress, history, notes, and disk files.
  await prisma.$transaction([
    prisma.rootFolder.update({
      where: { id: folder.id },
      data: { isRemoved: true, isOnline: false },
    }),
    prisma.playlist.updateMany({
      where: { rootFolderId: folder.id },
      data: { isOnline: false },
    }),
  ]);
  void refreshWatchers();

  res.json({ success: true, id: folder.id });
});
