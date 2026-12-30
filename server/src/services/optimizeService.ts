import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Video } from '@prisma/client';
import { OPTIMIZED_DIR } from '../config/env.js';
import { getMediaAvailability } from './mediaService.js';

export type OptimizationStatus = 'idle' | 'running' | 'done' | 'error';

interface OptimizeJob {
  fileHash: string;
  status: 'running' | 'error';
  error: string | null;
}

export interface OptimizationState {
  status: OptimizationStatus;
  error: string | null;
  hasOptimizedCopy: boolean;
}

const jobs = new Map<string, OptimizeJob>();

export function optimizedFileName(video: Pick<Video, 'id' | 'fileHash'>): string {
  return `${video.id}-${video.fileHash.slice(0, 16)}.mp4`;
}

export function optimizedAbsolutePath(video: Pick<Video, 'id' | 'fileHash'>): string {
  return path.join(OPTIMIZED_DIR, optimizedFileName(video));
}

export function hasOptimizedCopy(video: Pick<Video, 'id' | 'fileHash'>): boolean {
  try {
    return fs.statSync(optimizedAbsolutePath(video)).size > 0;
  } catch {
    return false;
  }
}

export function getOptimizationState(video: Pick<Video, 'id' | 'fileHash'>): OptimizationState {
  if (hasOptimizedCopy(video)) {
    return { status: 'done', error: null, hasOptimizedCopy: true };
  }
  const job = jobs.get(video.id);
  if (job && job.fileHash === video.fileHash) {
    if (job.status === 'running') {
      return { status: 'running', error: null, hasOptimizedCopy: false };
    }
    return { status: 'error', error: job.error, hasOptimizedCopy: false };
  }
  return { status: 'idle', error: null, hasOptimizedCopy: false };
}

export interface StartOptimizationResult {
  status: OptimizationStatus;
  started: boolean;
  error: string | null;
}

/**
 * Starts a background ffmpeg job writing a browser-native H.264/AAC MP4 copy
 * into data/cache/optimized. Original lecture files are never modified.
 */
export function startOptimization(video: Video): StartOptimizationResult {
  const availability = getMediaAvailability();
  if (!availability.ffmpeg) {
    return {
      status: 'error',
      started: false,
      error: 'ffmpeg is not available on this system',
    };
  }

  const existingState = getOptimizationState(video);
  if (existingState.status === 'done') {
    return { status: 'done', started: false, error: null };
  }
  if (existingState.status === 'running') {
    return { status: 'running', started: false, error: null };
  }

  fs.mkdirSync(OPTIMIZED_DIR, { recursive: true });
  const finalPath = optimizedAbsolutePath(video);
  const tempPath = `${finalPath}.part`;

  const isH264 = (video.videoCodec ?? '').toLowerCase() === 'h264';
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    video.filePath,
    '-map',
    '0:v:0?',
    '-map',
    '0:a:0?',
  ];

  if (isH264) {
    args.push('-c:v', 'copy');
  } else {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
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
    '+faststart',
    '-f',
    'mp4',
    tempPath,
  );

  const job: OptimizeJob = {
    fileHash: video.fileHash,
    status: 'running',
    error: null,
  };
  jobs.set(video.id, job);

  let child: ReturnType<typeof spawn>;
  try {
    child = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    job.status = 'error';
    job.error = message;
    return { status: 'error', started: false, error: message };
  }

  let stderr = '';
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', (chunk: string) => {
    stderr += chunk;
    if (stderr.length > 4000) {
      stderr = stderr.slice(-4000);
    }
  });

  child.on('error', (error) => {
    job.status = 'error';
    job.error = `ffmpeg failed to start: ${error.message}`;
    fs.rmSync(tempPath, { force: true });
  });

  child.on('close', (code) => {
    if (job.status === 'error') {
      return;
    }
    if (code === 0 && fs.existsSync(tempPath)) {
      try {
        fs.renameSync(tempPath, finalPath);
        jobs.delete(video.id);
      } catch (error) {
        job.status = 'error';
        job.error = error instanceof Error ? error.message : String(error);
        fs.rmSync(tempPath, { force: true });
      }
      return;
    }
    job.status = 'error';
    job.error =
      stderr.trim().slice(-800) || `ffmpeg exited with status ${code ?? 'unknown'}`;
    fs.rmSync(tempPath, { force: true });
  });

  return { status: 'running', started: true, error: null };
}
