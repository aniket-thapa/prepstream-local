import path from 'node:path';
import { watch, type FSWatcher } from 'chokidar';
import {
  DOCUMENT_EXTENSIONS,
  IGNORED_DIRECTORY_NAMES,
  VIDEO_EXTENSIONS,
} from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { triggerSync } from './syncService.js';

interface WatchedRoot {
  watcher: FSWatcher;
  absPath: string;
}

const watchedRoots = new Map<string, WatchedRoot>();
const debounceTimers = new Map<string, NodeJS.Timeout>();
let refreshChain: Promise<void> = Promise.resolve();

function isAllowedFile(changedPath: string): boolean {
  const ext = path.extname(changedPath).toLowerCase();
  return VIDEO_EXTENSIONS.has(ext) || DOCUMENT_EXTENSIONS.has(ext);
}

function scheduleFolderSync(folderId: string): void {
  const existing = debounceTimers.get(folderId);
  if (existing) {
    clearTimeout(existing);
  }
  const timer = setTimeout(() => {
    debounceTimers.delete(folderId);
    void triggerSync(folderId);
  }, 1000);
  debounceTimers.set(folderId, timer);
}

function attachWatcher(folderId: string, absPath: string): WatchedRoot {
  const watcher = watch(absPath, {
    ignoreInitial: true,
    persistent: true,
    awaitWriteFinish: {
      stabilityThreshold: 2000,
      pollInterval: 500,
    },
    ignored: (candidatePath: string) => {
      const base = path.basename(candidatePath);
      return base.startsWith('.') || IGNORED_DIRECTORY_NAMES.has(base);
    },
  });

  watcher.on('all', (event, changedPath) => {
    if (event === 'addDir' || event === 'unlinkDir') {
      scheduleFolderSync(folderId);
      return;
    }
    if (
      (event === 'add' || event === 'change' || event === 'unlink') &&
      isAllowedFile(changedPath)
    ) {
      scheduleFolderSync(folderId);
    }
  });

  watcher.on('error', (error) => {
    console.warn('[watcher] Watcher error:', error instanceof Error ? error.message : error);
  });

  return { watcher, absPath };
}

async function performWatcherRefresh(): Promise<void> {
  // Local watchers must strictly ignore GDRIVE virtual gdrive:// roots.
  const onlineFolders = await prisma.rootFolder.findMany({
    where: { isOnline: true, sourceType: 'LOCAL', isRemoved: false },
    select: { id: true, absPath: true },
  });

  const desired = new Map(
    onlineFolders.map((folder) => [folder.id, path.resolve(folder.absPath)]),
  );

  for (const [folderId, entry] of watchedRoots) {
    const target = desired.get(folderId);
    if (!target || target !== entry.absPath) {
      await entry.watcher.close().catch(() => undefined);
      watchedRoots.delete(folderId);
      const timer = debounceTimers.get(folderId);
      if (timer) {
        clearTimeout(timer);
        debounceTimers.delete(folderId);
      }
    }
  }

  for (const [folderId, absPath] of desired) {
    if (!watchedRoots.has(folderId)) {
      watchedRoots.set(folderId, attachWatcher(folderId, absPath));
    }
  }
}

/** Syncs active chokidar watchers with online RootFolder rows. */
export function refreshWatchers(): Promise<void> {
  refreshChain = refreshChain.then(performWatcherRefresh).catch((error) => {
    console.error('[watcher] Refresh failed:', error);
  });
  return refreshChain;
}

export async function closeWatchers(): Promise<void> {
  for (const timer of debounceTimers.values()) {
    clearTimeout(timer);
  }
  debounceTimers.clear();

  const entries = [...watchedRoots.values()];
  watchedRoots.clear();
  await Promise.all(entries.map((entry) => entry.watcher.close().catch(() => undefined)));
}
