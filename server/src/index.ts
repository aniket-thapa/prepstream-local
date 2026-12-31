import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { HOST, PORT, PUBLIC_DIR } from './config/env.js';
import { disconnectDatabase, initDatabase } from './db/prisma.js';
import { seedDefaultProfile } from './db/seed.js';
import { analyticsRouter } from './routes/analyticsRoutes.js';
import { courseRouter } from './routes/courseRoutes.js';
import { customPlaylistRouter } from './routes/customPlaylistRoutes.js';
import { folderRouter } from './routes/folderRoutes.js';
import { fsRouter } from './routes/fsRoutes.js';
import { gdriveRouter } from './routes/gdriveRoutes.js';
import { healthRouter } from './routes/healthRoutes.js';
import { historyRouter } from './routes/historyRoutes.js';
import { homeRouter } from './routes/homeRoutes.js';
import { noteRouter } from './routes/noteRoutes.js';
import { playlistRouter } from './routes/playlistRoutes.js';
import { profileRouter } from './routes/profileRoutes.js';
import { progressRouter } from './routes/progressRoutes.js';
import { searchRouter } from './routes/searchRoutes.js';
import { streamRouter } from './routes/streamRoutes.js';
import { videoRouter } from './routes/videoRoutes.js';
import { openBrowser, probePrepStream } from './services/browserService.js';
import { startGdriveAutoSync, stopGdriveAutoSync } from './services/gdriveSyncService.js';
import { initMediaTools } from './services/mediaService.js';
import { detectLanUrl } from './services/networkService.js';
import { triggerSync } from './services/syncService.js';
import { closeWatchers, refreshWatchers } from './services/watcherService.js';
import { backfillCourseGrouping } from './utils/courseGrouping.js';
import { HttpError } from './utils/httpError.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ type: 'text/plain', limit: '2mb' }));

app.use('/api', healthRouter);
app.use('/api', fsRouter);
app.use('/api', folderRouter);
app.use('/api', playlistRouter);
app.use('/api', courseRouter);
app.use('/api', streamRouter);
app.use('/api', videoRouter);
app.use('/api', noteRouter);
app.use('/api', progressRouter);
app.use('/api', historyRouter);
app.use('/api', homeRouter);
app.use('/api', customPlaylistRouter);
app.use('/api', searchRouter);
app.use('/api', analyticsRouter);
app.use('/api', profileRouter);
app.use('/api', gdriveRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR));
  app.use((req, res, next) => {
    if (req.method !== 'GET') {
      next();
      return;
    }
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });
}

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }

  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({ error: 'Malformed JSON request body' });
    return;
  }

  console.error('[server] Unhandled error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

function shouldOpenBrowser(): boolean {
  if (process.env.NO_BROWSER === '1') {
    return false;
  }
  return process.env.npm_lifecycle_event !== 'dev';
}

function logStartupUrls(port: number): void {
  console.log(`[server] PrepStream Local listening on http://localhost:${port}`);
  const lanUrl = detectLanUrl(port);
  if (lanUrl) {
    console.log(`[server] LAN: ${lanUrl}`);
  }
}

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}

async function start(): Promise<void> {
  await initDatabase();
  await seedDefaultProfile();
  await initMediaTools();
  await backfillCourseGrouping();

  const server = app.listen(PORT, HOST);
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (error) => reject(error));
  });

  logStartupUrls(PORT);
  const localUrl = `http://localhost:${PORT}`;
  if (shouldOpenBrowser()) {
    openBrowser(localUrl);
  }

  void refreshWatchers();
  void triggerSync().then(() => refreshWatchers());
  startGdriveAutoSync();

  server.on('error', (error) => {
    console.error('[server] Server error:', error);
  });

  const shutdown = async () => {
    stopGdriveAutoSync();
    server.close();
    await closeWatchers();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown();
  });
  process.on('SIGTERM', () => {
    void shutdown();
  });
}

start().catch(async (error: unknown) => {
  if (isErrnoException(error) && error.code === 'EADDRINUSE') {
    const localUrl = `http://localhost:${PORT}`;
    const alreadyRunning = await probePrepStream(PORT);
    if (alreadyRunning) {
      console.log(`[server] PrepStream Local is already running at ${localUrl}`);
      if (shouldOpenBrowser()) {
        openBrowser(localUrl);
      }
      await disconnectDatabase();
      process.exit(0);
    }
    console.error(
      `[server] Port ${PORT} is already in use by another application. Set PORT to a free port.`,
    );
    await disconnectDatabase();
    process.exit(1);
  }

  console.error('[server] Failed to start:', error);
  await disconnectDatabase();
  process.exit(1);
});
