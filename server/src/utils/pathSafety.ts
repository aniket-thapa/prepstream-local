import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../db/prisma.js';
import { HttpError } from './httpError.js';

/**
 * Returns true when targetPath resolves strictly inside rootAbs.
 * Uses path.relative so prefix tricks like `/lectures-evil` never pass.
 */
export function isPathInside(rootAbs: string, targetPath: string): boolean {
  const resolvedRoot = path.resolve(rootAbs);
  const resolvedTarget = path.resolve(targetPath);
  const relative = path.relative(resolvedRoot, resolvedTarget);
  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

/** Resolves a relative path against a root, returning null if it escapes the root. */
export function resolveWithinRoot(rootAbs: string, relativePath: string): string | null {
  const resolvedRoot = path.resolve(rootAbs);
  const candidate = path.resolve(resolvedRoot, relativePath);
  if (!isPathInside(resolvedRoot, candidate)) {
    return null;
  }
  return candidate;
}

async function safeRealpath(filePath: string): Promise<string | null> {
  try {
    return await fs.promises.realpath(filePath);
  } catch {
    return null;
  }
}

export async function findContainingRoot(targetPath: string) {
  // Local filesystem containment applies only to LOCAL roots; GDRIVE uses gdrive:// URIs.
  const roots = await prisma.rootFolder.findMany({
    where: { sourceType: 'LOCAL', isRemoved: false },
    select: { id: true, name: true, absPath: true, isOnline: true },
  });
  const resolvedTarget = path.resolve(targetPath);
  const realTarget = await safeRealpath(resolvedTarget);

  for (const root of roots) {
    if (!isPathInside(root.absPath, resolvedTarget)) {
      continue;
    }
    if (realTarget) {
      const realRoot = await safeRealpath(root.absPath);
      if (realRoot && !isPathInside(realRoot, realTarget)) {
        continue;
      }
    }
    return root;
  }
  return null;
}

/**
 * Verifies that a file path from SQLite still lives inside a registered root folder.
 * Throws 403 when the path escapes every registered root, symlinks outside its root,
 * or points into a root whose drive is offline.
 */
export async function assertPathWithinRegisteredRoots(targetPath: string) {
  const root = await findContainingRoot(targetPath);
  if (!root) {
    throw new HttpError(403, 'File path is outside registered lecture folders');
  }
  if (!root.isOnline) {
    throw new HttpError(403, 'Lecture folder is offline');
  }
  return root;
}
