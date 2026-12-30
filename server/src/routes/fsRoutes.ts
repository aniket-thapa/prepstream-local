import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { IGNORED_DIRECTORY_NAMES } from '../config/env.js';
import { naturalCompare } from '../utils/naturalSort.js';
import { HttpError } from '../utils/httpError.js';

export const fsRouter = Router();

interface DirectoryEntry {
  name: string;
  path: string;
  isDirectory: true;
}

const browseQuerySchema = z.object({
  path: z.string().optional(),
});

function existingDirectory(candidatePath: string, name: string): DirectoryEntry | null {
  try {
    if (!fs.statSync(candidatePath).isDirectory()) {
      return null;
    }
    return { name, path: candidatePath, isDirectory: true };
  } catch {
    return null;
  }
}

function listRootLocations(): DirectoryEntry[] {
  const candidates: DirectoryEntry[] = [];
  const homeDir = os.homedir();

  if (process.platform === 'win32') {
    for (let code = 65; code <= 90; code += 1) {
      const letter = String.fromCharCode(code);
      const drivePath = `${letter}:\\`;
      const entry = existingDirectory(drivePath, `Local Disk (${letter}:)`);
      if (entry) {
        candidates.push(entry);
      }
    }
    const homeEntry = existingDirectory(homeDir, 'Home');
    if (homeEntry) {
      candidates.push(homeEntry);
    }
  } else if (process.platform === 'darwin') {
    const macCandidates: Array<[string, string]> = [
      ['/', 'Root (/)'],
      ['/Users', 'Users'],
      [homeDir, 'Home'],
      ['/Volumes', 'Volumes'],
    ];
    for (const [candidatePath, label] of macCandidates) {
      const entry = existingDirectory(candidatePath, label);
      if (entry) {
        candidates.push(entry);
      }
    }
  } else {
    const username = os.userInfo().username;
    const linuxCandidates: Array<[string, string]> = [
      ['/', 'Root (/)'],
      [homeDir, 'Home'],
      ['/media', 'Media'],
      [`/media/${username}`, 'Removable Media'],
      ['/mnt', 'Mounts'],
      [`/run/media/${username}`, 'Auto-mounted Drives'],
    ];
    for (const [candidatePath, label] of linuxCandidates) {
      const entry = existingDirectory(candidatePath, label);
      if (entry) {
        candidates.push(entry);
      }
    }
  }

  const seen = new Set<string>();
  return candidates.filter((entry) => {
    const key = path.resolve(entry.path);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

fsRouter.get('/fs/browse', async (req, res) => {
  const parsed = browseQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid query parameters',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const rawPath = parsed.data.path?.trim();

  if (!rawPath) {
    res.json({
      path: null,
      parentPath: null,
      entries: listRootLocations(),
    });
    return;
  }

  if (!path.isAbsolute(rawPath)) {
    throw new HttpError(400, 'Path must be an absolute filesystem path');
  }

  const resolvedPath = path.resolve(rawPath);

  let stats: fs.Stats;
  try {
    stats = await fs.promises.stat(resolvedPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new HttpError(404, 'Path not found');
    }
    if (code === 'EACCES' || code === 'EPERM') {
      throw new HttpError(403, 'Permission denied while reading path');
    }
    throw error;
  }

  if (!stats.isDirectory()) {
    throw new HttpError(400, 'Path is not a directory');
  }

  let dirents: fs.Dirent[];
  try {
    dirents = await fs.promises.readdir(resolvedPath, { withFileTypes: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EACCES' || code === 'EPERM') {
      throw new HttpError(403, 'Permission denied while reading directory');
    }
    throw error;
  }

  const entries: DirectoryEntry[] = [];

  for (const dirent of dirents) {
    if (dirent.name.startsWith('.') || IGNORED_DIRECTORY_NAMES.has(dirent.name)) {
      continue;
    }

    const fullPath = path.join(resolvedPath, dirent.name);
    let isDirectory = dirent.isDirectory();

    if (!isDirectory && dirent.isSymbolicLink()) {
      try {
        isDirectory = (await fs.promises.stat(fullPath)).isDirectory();
      } catch {
        isDirectory = false;
      }
    }

    if (isDirectory) {
      entries.push({
        name: dirent.name,
        path: fullPath,
        isDirectory: true,
      });
    }
  }

  entries.sort((a, b) => naturalCompare(a.name, b.name));

  const parentPath = path.dirname(resolvedPath);
  res.json({
    path: resolvedPath,
    parentPath: parentPath === resolvedPath ? null : parentPath,
    entries,
  });
});
