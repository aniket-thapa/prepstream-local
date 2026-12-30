import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { THUMB_DIR } from '../config/env.js';

export interface VideoMetadata {
  durationSec: number;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  containerFormat: string;
  isBrowserCompatible: boolean;
}

interface MediaAvailability {
  ffmpeg: boolean;
  ffprobe: boolean;
  checked: boolean;
}

const availability: MediaAvailability = {
  ffmpeg: false,
  ffprobe: false,
  checked: false,
};

const BROWSER_CONTAINERS = new Set(['mp4', 'webm', 'm4v', 'mov']);
const BROWSER_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1']);
const BROWSER_AUDIO_CODECS = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac']);

function runBinary(
  binary: string,
  args: string[],
  options: { timeout?: number; maxBuffer?: number } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      binary,
      args,
      {
        timeout: options.timeout ?? 30_000,
        maxBuffer: options.maxBuffer ?? 16 * 1024 * 1024,
      },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(stdout);
      },
    );
  });
}

export async function initMediaTools(): Promise<MediaAvailability> {
  const [ffmpeg, ffprobe] = await Promise.all([
    runBinary('ffmpeg', ['-version'], { timeout: 2500 })
      .then(() => true)
      .catch(() => false),
    runBinary('ffprobe', ['-version'], { timeout: 2500 })
      .then(() => true)
      .catch(() => false),
  ]);

  availability.ffmpeg = ffmpeg;
  availability.ffprobe = ffprobe;
  availability.checked = true;

  if (!ffmpeg || !ffprobe) {
    console.warn(
      `[media] ffmpeg=${ffmpeg ? 'ok' : 'missing'} ffprobe=${ffprobe ? 'ok' : 'missing'} — thumbnails and transcode disabled`,
    );
  }

  return { ...availability };
}

export function getMediaAvailability(): MediaAvailability {
  return { ...availability };
}

export function isBrowserCompatible(input: {
  containerFormat: string | null;
  videoCodec: string | null;
  audioCodec: string | null;
}): boolean {
  const container = (input.containerFormat ?? '').toLowerCase();
  if (!BROWSER_CONTAINERS.has(container)) {
    return false;
  }
  if (input.videoCodec && !BROWSER_VIDEO_CODECS.has(input.videoCodec.toLowerCase())) {
    return false;
  }
  if (input.audioCodec && !BROWSER_AUDIO_CODECS.has(input.audioCodec.toLowerCase())) {
    return false;
  }
  return true;
}

function containerFromPath(filePath: string): string {
  return path.extname(filePath).replace(/^\./, '').toLowerCase() || 'unknown';
}

function fallbackMetadata(filePath: string): VideoMetadata {
  const containerFormat = containerFromPath(filePath);
  return {
    durationSec: 0,
    width: null,
    height: null,
    videoCodec: null,
    audioCodec: null,
    containerFormat,
    isBrowserCompatible: BROWSER_CONTAINERS.has(containerFormat),
  };
}

interface FfprobeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  duration?: string;
}

interface FfprobeOutput {
  streams?: FfprobeStream[];
  format?: {
    duration?: string;
    format_name?: string;
  };
}

/**
 * Reads stream metadata with ffprobe. Corrupt files or missing ffprobe
 * degrade to zero-duration metadata instead of throwing.
 */
export async function probeVideo(filePath: string): Promise<VideoMetadata> {
  if (!availability.checked) {
    await initMediaTools();
  }
  if (!availability.ffprobe) {
    return fallbackMetadata(filePath);
  }

  try {
    const stdout = await runBinary('ffprobe', [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      filePath,
    ]);

    const parsed = JSON.parse(stdout) as FfprobeOutput;
    const streams = parsed.streams ?? [];
    const videoStream = streams.find((stream) => stream.codec_type === 'video');
    const audioStream = streams.find((stream) => stream.codec_type === 'audio');

    const rawDuration = parsed.format?.duration ?? videoStream?.duration;
    const parsedDuration = rawDuration !== undefined ? Number(rawDuration) : 0;
    const durationSec = Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : 0;

    const containerFormat = containerFromPath(filePath);
    const videoCodec = videoStream?.codec_name?.toLowerCase() ?? null;
    const audioCodec = audioStream?.codec_name?.toLowerCase() ?? null;

    return {
      durationSec,
      width: videoStream?.width ?? null,
      height: videoStream?.height ?? null,
      videoCodec,
      audioCodec,
      containerFormat,
      isBrowserCompatible: isBrowserCompatible({
        containerFormat,
        videoCodec,
        audioCodec,
      }),
    };
  } catch (error) {
    console.warn(
      `[media] ffprobe failed for ${path.basename(filePath)}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return fallbackMetadata(filePath);
  }
}

export function thumbnailRelativePath(videoId: string): string {
  return `${videoId}.jpg`;
}

export function thumbnailAbsolutePath(relativePath: string): string {
  return path.join(THUMB_DIR, relativePath);
}

interface ThumbnailJob {
  videoId: string;
  filePath: string;
  durationSec: number;
}

const THUMBNAIL_CONCURRENCY = 2;
const thumbnailQueue: ThumbnailJob[] = [];
let activeThumbnailJobs = 0;

async function generateThumbnail(job: ThumbnailJob): Promise<void> {
  if (!availability.checked) {
    await initMediaTools();
  }
  if (!availability.ffmpeg || job.durationSec <= 0) {
    return;
  }

  const outputPath = thumbnailAbsolutePath(thumbnailRelativePath(job.videoId));
  const timestamp = Math.min(job.durationSec * 0.1, 30);

  try {
    await fs.promises.mkdir(THUMB_DIR, { recursive: true });
    await runBinary('ffmpeg', [
      '-ss',
      timestamp.toFixed(3),
      '-i',
      job.filePath,
      '-vframes',
      '1',
      '-vf',
      'scale=480:-1',
      '-q:v',
      '4',
      '-y',
      outputPath,
    ]);
  } catch (error) {
    console.warn(
      `[media] thumbnail failed for ${path.basename(job.filePath)}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    await fs.promises.rm(outputPath, { force: true }).catch(() => undefined);
  }
}

function pumpThumbnailQueue(): void {
  while (activeThumbnailJobs < THUMBNAIL_CONCURRENCY && thumbnailQueue.length > 0) {
    const job = thumbnailQueue.shift();
    if (!job) {
      return;
    }
    activeThumbnailJobs += 1;
    void generateThumbnail(job).finally(() => {
      activeThumbnailJobs -= 1;
      pumpThumbnailQueue();
    });
  }
}

export function enqueueThumbnail(job: ThumbnailJob): void {
  if (!availability.checked) {
    void initMediaTools().then(() => {
      if (availability.ffmpeg && job.durationSec > 0) {
        thumbnailQueue.push(job);
        pumpThumbnailQueue();
      }
    });
    return;
  }
  if (!availability.ffmpeg || job.durationSec <= 0) {
    return;
  }
  thumbnailQueue.push(job);
  pumpThumbnailQueue();
}

export function getThumbnailQueueStats(): { pending: number; active: number } {
  return {
    pending: thumbnailQueue.length,
    active: activeThumbnailJobs,
  };
}
