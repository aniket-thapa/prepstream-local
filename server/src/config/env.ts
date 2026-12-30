import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

/** Resolves to the `/server` directory from both `src/config` and `dist/config`. */
export const SERVER_ROOT = path.resolve(currentDir, '..', '..');
export const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

export const PORT = Number(process.env.PORT) || 3456;
export const HOST = '0.0.0.0';

/** Runtime data folder. Defaults to `<repo>/data` regardless of process cwd. */
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(REPO_ROOT, 'data');

export const THUMB_DIR = path.join(DATA_DIR, 'cache', 'thumbnails');
export const OPTIMIZED_DIR = path.join(DATA_DIR, 'cache', 'optimized');
export const PUBLIC_DIR = path.join(SERVER_ROOT, 'public');

export const VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mkv',
  '.webm',
  '.mov',
  '.m4v',
  '.avi',
  '.ts',
]);

export const DOCUMENT_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.txt',
]);

export const IGNORED_DIRECTORY_NAMES = new Set([
  'node_modules',
  '$RECYCLE.BIN',
  'System Volume Information',
]);

export function ensureDataDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  fs.mkdirSync(OPTIMIZED_DIR, { recursive: true });
}
