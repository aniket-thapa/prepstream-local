import { Router } from 'express';
import { execFile } from 'node:child_process';
import { PORT } from '../config/env.js';
import { getLanShareInfo } from '../services/networkService.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const healthRouter = Router();

function checkBinary(binary: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(binary, ['-version'], { timeout: 2500 }, (error) => {
      resolve(!error);
    });
  });
}

healthRouter.get('/health', async (req, res) => {
  const [ffmpegAvailable, ffprobeAvailable, activeProfile, lanShare] = await Promise.all([
    checkBinary('ffmpeg'),
    checkBinary('ffprobe'),
    resolveActiveProfile(req),
    getLanShareInfo(PORT),
  ]);

  res.json({
    status: 'ok',
    version: '0.1.0',
    port: PORT,
    lanUrl: lanShare.lanUrl,
    localUrl: lanShare.localUrl,
    qrDataUrl: lanShare.qrDataUrl,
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
