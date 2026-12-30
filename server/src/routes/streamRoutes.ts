import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { OPTIMIZED_DIR, THUMB_DIR } from '../config/env.js';
import { prisma } from '../db/prisma.js';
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

function parseByteRange(header: string, fileSize: number): ByteRange | null {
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
      end = Math.min(start + DEFAULT_CHUNK_SIZE - 1, fileSize - 1);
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

async function resolveVideoOrThrow(id: string) {
  const video = await prisma.video.findUnique({ where: { id } });
  if (!video) {
    throw new HttpError(404, 'Video not found');
  }
  return video;
}

streamRouter.get('/stream/video/:id', async (req: Request, res: Response) => {
  const parsed = idParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid video id' });
    return;
  }

  const video = await resolveVideoOrThrow(parsed.data.id);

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
  await assertPathWithinRegisteredRoots(video.filePath);

  let sourcePath = path.resolve(video.filePath);
  let sourceIsH264 = (video.videoCodec ?? '').toLowerCase() === 'h264';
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

  const startSec = parsedQuery.data.start ?? 0;
  const args: string[] = ['-hide_banner', '-loglevel', 'error'];
  if (startSec > 0) {
    args.push('-ss', startSec.toFixed(3));
  }
  args.push('-i', sourcePath, '-map', '0:v:0?', '-map', '0:a:0?');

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
  const doc = await prisma.studyDocument.findUnique({ where: { id: parsed.data.id } });
  if (!doc) {
    throw new HttpError(404, 'Document not found');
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
