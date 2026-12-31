import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { StudyDocument, Video } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { OPTIMIZED_DIR, THUMB_DIR } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { getAccessToken } from '../services/gdriveAuthService.js';
import { getMediaAvailability } from '../services/mediaService.js';
import { hasOptimizedCopy, optimizedFileName } from '../services/optimizeService.js';
import { HttpError } from '../utils/httpError.js';
import {
  assertPathWithinRegisteredRoots,
  resolveWithinRoot,
} from '../utils/pathSafety.js';

export const streamRouter = Router();

const idParamsSchema = z.object({
  id: z.string().trim().min(1, 'Id is required'),
});

const transcodeQuerySchema = z.object({
  start: z.coerce.number().finite().min(0).optional(),
});

const DEFAULT_CHUNK_SIZE = 2 * 1024 * 1024;
const DRIVE_CHUNK_SIZE = 4 * 1024 * 1024;
const DRIVE_API_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_RETRY_DELAYS_MS = [500, 1500, 3500];
const DRIVE_HEADERS_TIMEOUT_MS = 15_000;

const VIDEO_CONTENT_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/x-m4v',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.ts': 'video/mp2t',
};

const DOCUMENT_CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
};

type ByteRange = { start: number; end: number };

function parseByteRange(
  header: string,
  fileSize: number,
  openEndedChunkSize = DEFAULT_CHUNK_SIZE,
): ByteRange | null {
  if (fileSize <= 0) {
    return null;
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) {
    return null;
  }
  const startRaw = match[1] ?? '';
  const endRaw = match[2] ?? '';
  if (startRaw === '' && endRaw === '') {
    return null;
  }

  let start: number;
  let end: number;

  if (startRaw === '') {
    const suffixLength = Number(endRaw);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) {
      return null;
    }
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = Number(startRaw);
    if (!Number.isInteger(start) || start < 0 || start >= fileSize) {
      return null;
    }
    if (endRaw === '') {
      end = Math.min(start + openEndedChunkSize - 1, fileSize - 1);
    } else {
      const requestedEnd = Number(endRaw);
      if (!Number.isInteger(requestedEnd) || requestedEnd < start) {
        return null;
      }
      end = Math.min(requestedEnd, fileSize - 1);
    }
  }

  return { start, end };
}

async function statRegularFile(filePath: string): Promise<fs.Stats | null> {
  try {
    const stats = await fs.promises.stat(filePath);
    return stats.isFile() ? stats : null;
  } catch {
    return null;
  }
}

function contentDispositionInline(fileName: string): string {
  const fallback = fileName
    .replace(/[^\x20-\x7E]/g, '_')
    .replace(/["\\]/g, '_')
    .slice(0, 180);
  return `inline; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

function placeholderThumbnailSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270" role="img" aria-label="Lecture thumbnail placeholder">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#242B37"/>
      <stop offset="55%" stop-color="#1B2029"/>
      <stop offset="100%" stop-color="#0B0D10"/>
    </linearGradient>
  </defs>
  <rect width="480" height="270" fill="url(#bg)"/>
  <rect x="0.5" y="0.5" width="479" height="269" fill="none" stroke="#252B36"/>
  <circle cx="240" cy="135" r="36" fill="#13161C" stroke="#252B36"/>
  <path d="M230 117 L260 135 L230 153 Z" fill="#3B82F6"/>
  <rect x="28" y="232" width="120" height="6" rx="3" fill="#252B36"/>
</svg>`;
}

interface DriveMediaTarget {
  accountId: string;
  fileId: string;
}

interface DriveMediaFetchOptions {
  range?: string;
  setController: (controller: AbortController) => void;
  isAborted: () => boolean;
}

function createAbortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'AbortError' || error.message.toLowerCase().includes('aborted'))
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function discardResponseBody(response: globalThis.Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // Body already closed or canceled.
  }
}

function driveMediaUrl(fileId: string): string {
  return `${DRIVE_API_FILES_URL}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
}

function resolveDriveMedia(source: {
  sourceType: string;
  driveAccountId: string | null;
  driveFileId: string | null;
}): DriveMediaTarget {
  if (source.sourceType !== 'GDRIVE') {
    throw new HttpError(400, 'File is not stored on Google Drive');
  }
  if (!source.driveAccountId || !source.driveFileId) {
    throw new HttpError(502, 'Google Drive file metadata is incomplete');
  }
  return { accountId: source.driveAccountId, fileId: source.driveFileId };
}

async function fetchDriveMedia(
  target: DriveMediaTarget,
  options: DriveMediaFetchOptions,
): Promise<globalThis.Response> {
  let forceRefresh = false;
  let authRetried = false;
  let retryAttempt = 0;

  while (true) {
    if (options.isAborted()) {
      throw createAbortError();
    }

    const token = await getAccessToken(target.accountId, { forceRefresh });
    forceRefresh = false;

    if (options.isAborted()) {
      throw createAbortError();
    }

    const controller = new AbortController();
    options.setController(controller);
    let timedOut = false;
    const headersTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, DRIVE_HEADERS_TIMEOUT_MS);

    let response: globalThis.Response;
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
      };
      if (options.range) {
        headers.Range = options.range;
      }
      response = await fetch(driveMediaUrl(target.fileId), {
        headers,
        signal: controller.signal,
      });
    } catch (error) {
      if (options.isAborted()) {
        throw createAbortError();
      }
      if (timedOut) {
        throw new HttpError(503, 'Google Drive request timed out');
      }
      if (isAbortError(error)) {
        throw createAbortError();
      }
      throw new HttpError(503, 'Unable to reach Google Drive');
    } finally {
      clearTimeout(headersTimer);
    }

    if (response.status === 401 && !authRetried) {
      authRetried = true;
      forceRefresh = true;
      await discardResponseBody(response);
      continue;
    }

    if (
      (response.status === 429 || response.status === 500 || response.status === 503) &&
      retryAttempt < DRIVE_RETRY_DELAYS_MS.length
    ) {
      const waitMs = DRIVE_RETRY_DELAYS_MS[retryAttempt] ?? 3500;
      retryAttempt += 1;
      await discardResponseBody(response);
      await delay(waitMs);
      if (options.isAborted()) {
        throw createAbortError();
      }
      continue;
    }

    if (!response.ok) {
      const status = response.status;
      await discardResponseBody(response);
      if (status === 401) {
        throw new HttpError(401, 'Google Drive authentication failed. Reconnect Google Drive.');
      }
      if (status === 404) {
        throw new HttpError(404, 'Google Drive file not found');
      }
      if (status === 416) {
        throw new HttpError(416, 'Requested range not satisfiable');
      }
      if (status === 429 || status >= 500) {
        throw new HttpError(503, `Google Drive request failed with status ${status}`);
      }
      throw new HttpError(502, `Google Drive request failed with status ${status}`);
    }

    return response;
  }
}

async function proxyDriveMedia(
  req: Request,
  res: Response,
  target: DriveMediaTarget,
  options: {
    range?: string;
    logLabel: string;
    configureHeaders: (upstream: globalThis.Response) => void;
  },
): Promise<void> {
  let aborted = false;
  let activeController: AbortController | null = null;
  let activeNodeStream: Readable | null = null;

  const onAbort = () => {
    aborted = true;
    activeController?.abort();
    if (activeNodeStream && !activeNodeStream.destroyed) {
      activeNodeStream.destroy();
    }
  };

  req.once('close', onAbort);
  res.once('close', onAbort);

  let upstream: globalThis.Response;
  try {
    upstream = await fetchDriveMedia(target, {
      range: options.range,
      setController: (controller) => {
        activeController = controller;
      },
      isAborted: () => aborted,
    });
  } catch (error) {
    req.off('close', onAbort);
    res.off('close', onAbort);
    if (aborted || isAbortError(error)) {
      return;
    }
    throw error;
  }

  if (aborted) {
    req.off('close', onAbort);
    res.off('close', onAbort);
    await discardResponseBody(upstream);
    return;
  }

  res.status(upstream.status === 206 ? 206 : 200);
  options.configureHeaders(upstream);

  if (!upstream.body) {
    req.off('close', onAbort);
    res.off('close', onAbort);
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(upstream.body);
  activeNodeStream = nodeStream;

  const cleanupStream = () => {
    if (!nodeStream.destroyed) {
      nodeStream.destroy();
    }
  };

  const detachListeners = () => {
    req.off('close', onAbort);
    res.off('close', onAbort);
    res.off('close', cleanupStream);
  };

  res.once('close', cleanupStream);
  res.once('finish', () => {
    detachListeners();
    cleanupStream();
  });

  nodeStream.on('error', (error) => {
    if (aborted || isAbortError(error)) {
      return;
    }
    console.warn(
      `[stream] Drive proxy error for ${options.logLabel}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    if (!res.writableEnded) {
      res.destroy();
    }
  });

  nodeStream.pipe(res);
}

async function streamDriveVideo(
  req: Request,
  res: Response,
  video: Video,
): Promise<void> {
  const target = resolveDriveMedia(video);
  const fileSize = Number(video.fileSizeBytes);
  const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
  let forwardRange: string | undefined;
  let parsedRange: ByteRange | null = null;

  if (rawRange) {
    if (fileSize > 0) {
      parsedRange = parseByteRange(rawRange, fileSize, DRIVE_CHUNK_SIZE);
      if (!parsedRange) {
        res.status(416);
        res.setHeader('Content-Range', `bytes */${fileSize}`);
        res.end();
        return;
      }
      forwardRange = `bytes=${parsedRange.start}-${parsedRange.end}`;
    } else {
      forwardRange = rawRange;
    }
  }

  await proxyDriveMedia(req, res, target, {
    range: forwardRange,
    logLabel: `video ${video.id}`,
    configureHeaders: (upstream) => {
      const contentType =
        upstream.headers.get('content-type') ||
        VIDEO_CONTENT_TYPES[path.extname(video.fileName).toLowerCase()] ||
        video.mimeType ||
        'application/octet-stream';
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      } else if (parsedRange && fileSize > 0) {
        res.setHeader(
          'Content-Range',
          `bytes ${parsedRange.start}-${parsedRange.end}/${fileSize}`,
        );
      }
    },
  });
}

async function streamDriveDocument(
  req: Request,
  res: Response,
  doc: StudyDocument,
): Promise<void> {
  const target = resolveDriveMedia(doc);
  await proxyDriveMedia(req, res, target, {
    logLabel: `document ${doc.id}`,
    configureHeaders: (upstream) => {
      const contentType =
        upstream.headers.get('content-type') ||
        DOCUMENT_CONTENT_TYPES[path.extname(doc.fileName).toLowerCase()] ||
        doc.mimeType ||
        'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', contentDispositionInline(doc.fileName));
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Accept-Ranges', 'none');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
    },
  });
}

async function resolveVideoOrThrow(id: string) {
  const video = await prisma.video.findUnique({
    where: { id },
    include: { playlist: { select: { rootFolder: { select: { isRemoved: true } } } } },
  });
  if (!video || video.playlist.rootFolder.isRemoved) {
    throw new HttpError(404, 'Video not found');
  }
  const { playlist: _playlist, ...plainVideo } = video;
  return plainVideo;
}

streamRouter.get('/stream/video/:id', async (req: Request, res: Response) => {
  const parsed = idParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid video id' });
    return;
  }

  const video = await resolveVideoOrThrow(parsed.data.id);

  if (video.sourceType === 'GDRIVE') {
    await streamDriveVideo(req, res, video);
    return;
  }

  // Strict path traversal guard: only serve files inside registered lecture roots.
  await assertPathWithinRegisteredRoots(video.filePath);

  let filePath = path.resolve(video.filePath);
  if (hasOptimizedCopy(video)) {
    const optimized = resolveWithinRoot(OPTIMIZED_DIR, optimizedFileName(video));
    if (optimized && (await statRegularFile(optimized))) {
      filePath = optimized;
    }
  }

  const stats = await statRegularFile(filePath);
  if (!stats) {
    throw new HttpError(404, 'Video file is missing on disk');
  }

  const fileSize = stats.size;
  const contentType =
    VIDEO_CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'no-store');

  const rangeHeader = req.headers.range;
  let status = 200;
  let start = 0;
  let end = fileSize - 1;

  if (rangeHeader) {
    const parsedRange = parseByteRange(rangeHeader, fileSize);
    if (!parsedRange) {
      res.status(416);
      res.setHeader('Content-Range', `bytes */${fileSize}`);
      res.end();
      return;
    }
    status = 206;
    start = parsedRange.start;
    end = parsedRange.end;
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
  }

  if (fileSize === 0) {
    res.status(200);
    res.setHeader('Content-Length', '0');
    res.end();
    return;
  }

  res.status(status);
  res.setHeader('Content-Length', String(end - start + 1));

  const stream = fs.createReadStream(filePath, { start, end });
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) {
      return;
    }
    cleaned = true;
    if (!stream.destroyed) {
      stream.destroy();
    }
  };

  req.on('close', cleanup);
  res.on('close', cleanup);

  stream.on('error', (error) => {
    cleanup();
    if (!res.headersSent) {
      res.status(500).json({ error: 'Unable to read video file' });
      return;
    }
    console.warn(
      `[stream] Read error for ${video.id}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    if (!res.writableEnded) {
      res.destroy();
    }
  });

  stream.pipe(res);
});

streamRouter.get('/stream/transcode/:id', async (req: Request, res: Response) => {
  const parsed = idParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid video id' });
    return;
  }
  const parsedQuery = transcodeQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({ error: 'Invalid start query parameter' });
    return;
  }

  const availability = getMediaAvailability();
  if (!availability.ffmpeg) {
    throw new HttpError(503, 'ffmpeg is not available on this system');
  }

  const video = await resolveVideoOrThrow(parsed.data.id);
  const isDriveVideo = video.sourceType === 'GDRIVE';
  let sourcePath = '';
  let driveInputUrl: string | null = null;
  let driveAccessToken: string | null = null;
  let sourceIsH264 = (video.videoCodec ?? '').toLowerCase() === 'h264';

  if (isDriveVideo) {
    const target = resolveDriveMedia(video);
    driveAccessToken = await getAccessToken(target.accountId);
    driveInputUrl = driveMediaUrl(target.fileId);
  } else {
    await assertPathWithinRegisteredRoots(video.filePath);
    sourcePath = path.resolve(video.filePath);
    if (hasOptimizedCopy(video)) {
      const optimized = resolveWithinRoot(OPTIMIZED_DIR, optimizedFileName(video));
      if (optimized && (await statRegularFile(optimized))) {
        sourcePath = optimized;
        sourceIsH264 = true;
      }
    }

    const stats = await statRegularFile(sourcePath);
    if (!stats) {
      throw new HttpError(404, 'Video file is missing on disk');
    }
  }

  const startSec = parsedQuery.data.start ?? 0;
  const args: string[] = ['-hide_banner', '-loglevel', 'error'];
  if (driveInputUrl && driveAccessToken) {
    args.push('-headers', `Authorization: Bearer ${driveAccessToken}\r\n`);
  }
  if (isDriveVideo || startSec > 0) {
    args.push('-ss', startSec.toFixed(3));
  }
  args.push('-i', driveInputUrl ?? sourcePath, '-map', '0:v:0?', '-map', '0:a:0?');

  if (sourceIsH264) {
    args.push('-c:v', 'copy');
  } else {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    );
  }
  args.push(
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    'frag_keyframe+empty_moov+default_base_moof',
    '-f',
    'mp4',
    'pipe:1',
  );

  res.status(200);
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Accel-Buffering', 'no');

  const child = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let clientClosed = false;
  let stderr = '';

  const killChild = () => {
    if (child.exitCode === null && !child.killed) {
      try {
        child.kill('SIGKILL');
      } catch {
        // Child already exited.
      }
    }
  };
  const cleanup = () => {
    clientClosed = true;
    killChild();
  };

  req.on('close', cleanup);
  res.on('close', cleanup);

  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', (chunk: string) => {
    stderr += chunk;
    if (stderr.length > 4000) {
      stderr = stderr.slice(-4000);
    }
  });

  child.on('error', (error) => {
    if (clientClosed) {
      return;
    }
    if (!res.headersSent) {
      res.status(503).json({ error: `Unable to start ffmpeg: ${error.message}` });
      return;
    }
    res.destroy();
  });

  child.stdout?.on('data', (chunk: Buffer) => {
    if (clientClosed) {
      return;
    }
    if (!res.write(chunk)) {
      child.stdout?.pause();
    }
  });
  child.stdout?.on('end', () => {
    if (!clientClosed && !res.writableEnded) {
      res.end();
    }
  });
  res.on('drain', () => {
    child.stdout?.resume();
  });
  child.on('close', (code) => {
    if (clientClosed) {
      return;
    }
    if (!res.writableEnded) {
      res.end();
    }
    if (code !== 0) {
      console.warn(
        `[stream] transcode exited with code ${code ?? 'unknown'} for ${video.id}: ${stderr
          .trim()
          .slice(-600)}`,
      );
    }
  });
});

streamRouter.get('/stream/thumb/:id', async (req: Request, res: Response) => {
  const parsed = idParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid video id' });
    return;
  }
  const video = await resolveVideoOrThrow(parsed.data.id);

  const relativeThumb = video.thumbnailPath ?? `${video.id}.jpg`;
  const resolvedThumb = resolveWithinRoot(THUMB_DIR, relativeThumb);
  const stats = resolvedThumb ? await statRegularFile(resolvedThumb) : null;

  if (resolvedThumb && stats) {
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Length', String(stats.size));
    const stream = fs.createReadStream(resolvedThumb);
    const cleanup = () => {
      if (!stream.destroyed) {
        stream.destroy();
      }
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).end();
      } else if (!res.writableEnded) {
        res.destroy();
      }
    });
    stream.pipe(res);
    return;
  }

  res.status(200);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(placeholderThumbnailSvg());
});

streamRouter.get('/stream/doc/:id', async (req: Request, res: Response) => {
  const parsed = idParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid document id' });
    return;
  }
  const docRow = await prisma.studyDocument.findUnique({
    where: { id: parsed.data.id },
    include: { playlist: { select: { rootFolder: { select: { isRemoved: true } } } } },
  });
  if (!docRow || docRow.playlist.rootFolder.isRemoved) {
    throw new HttpError(404, 'Document not found');
  }
  const { playlist: _playlist, ...doc } = docRow;

  if (doc.sourceType === 'GDRIVE') {
    await streamDriveDocument(req, res, doc);
    return;
  }

  await assertPathWithinRegisteredRoots(doc.filePath);

  const filePath = path.resolve(doc.filePath);
  const stats = await statRegularFile(filePath);
  if (!stats) {
    throw new HttpError(404, 'Document file is missing on disk');
  }

  const contentType =
    DOCUMENT_CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', contentDispositionInline(doc.fileName));
  res.setHeader('Content-Length', String(stats.size));
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Accept-Ranges', 'none');

  const stream = fs.createReadStream(filePath);
  const cleanup = () => {
    if (!stream.destroyed) {
      stream.destroy();
    }
  };
  req.on('close', cleanup);
  res.on('close', cleanup);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Unable to read document file' });
    } else if (!res.writableEnded) {
      res.destroy();
    }
  });
  stream.pipe(res);
});
