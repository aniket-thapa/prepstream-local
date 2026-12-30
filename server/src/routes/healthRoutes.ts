import { Router } from 'express';
import { execFile } from 'node:child_process';
import os from 'node:os';
import { PORT } from '../config/env.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const healthRouter = Router();

function checkBinary(binary: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(binary, ['-version'], { timeout: 2500 }, (error) => {
      resolve(!error);
    });
  });
}

function detectLanUrl(port: number): string | null {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];

  for (const entries of Object.values(interfaces)) {
    for (const info of entries ?? []) {
      if (info.family === 'IPv4' && !info.internal) {
        addresses.push(info.address);
      }
    }
  }

  const address = addresses[0];
  return address ? `http://${address}:${port}` : null;
}

healthRouter.get('/health', async (req, res) => {
  const [ffmpegAvailable, ffprobeAvailable, activeProfile] = await Promise.all([
    checkBinary('ffmpeg'),
    checkBinary('ffprobe'),
    resolveActiveProfile(req),
  ]);

  res.json({
    status: 'ok',
    version: '0.1.0',
    port: PORT,
    lanUrl: detectLanUrl(PORT),
    ffmpegAvailable,
    ffprobeAvailable,
    activeProfile: activeProfile
      ? {
          id: activeProfile.id,
          name: activeProfile.name,
          avatarColor: activeProfile.avatarColor,
          dailyGoalMins: activeProfile.dailyGoalMins,
        }
      : null,
    timestamp: new Date().toISOString(),
  });
});
