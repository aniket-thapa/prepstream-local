import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { HOST, PORT, PUBLIC_DIR } from './config/env.js';
import { disconnectDatabase, initDatabase } from './db/prisma.js';
import { seedDefaultProfile } from './db/seed.js';
import { analyticsRouter } from './routes/analyticsRoutes.js';
import { customPlaylistRouter } from './routes/customPlaylistRoutes.js';
import { folderRouter } from './routes/folderRoutes.js';
import { fsRouter } from './routes/fsRoutes.js';
import { healthRouter } from './routes/healthRoutes.js';
import { historyRouter } from './routes/historyRoutes.js';
import { homeRouter } from './routes/homeRoutes.js';
import { noteRouter } from './routes/noteRoutes.js';
import { playlistRouter } from './routes/playlistRoutes.js';
import { progressRouter } from './routes/progressRoutes.js';
import { searchRouter } from './routes/searchRoutes.js';
import { streamRouter } from './routes/streamRoutes.js';
import { videoRouter } from './routes/videoRoutes.js';
import { initMediaTools } from './services/mediaService.js';
import { triggerSync } from './services/syncService.js';
import { closeWatchers, refreshWatchers } from './services/watcherService.js';
import { HttpError } from './utils/httpError.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(express.text({ type: 'text/plain', limit: '2mb' }));

app.use('/api', healthRouter);
app.use('/api', fsRouter);
app.use('/api', folderRouter);
app.use('/api', playlistRouter);
app.use('/api', streamRouter);
app.use('/api', videoRouter);
app.use('/api', noteRouter);
app.use('/api', progressRouter);
app.use('/api', historyRouter);
app.use('/api', homeRouter);
app.use('/api', customPlaylistRouter);
app.use('/api', searchRouter);
app.use('/api', analyticsRouter);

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

function logLanUrls(port: number): void {
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    for (const info of entries ?? []) {
      if (info.family === 'IPv4' && !info.internal) {
        console.log(`[server] LAN: http://${info.address}:${port}`);
      }
    }
  }
}

async function start(): Promise<void> {
  await initDatabase();
  await seedDefaultProfile();
  await initMediaTools();

  const server = app.listen(PORT, HOST, () => {
    console.log(`[server] PrepStream Local listening on http://localhost:${PORT}`);
    logLanUrls(PORT);
  });

  void refreshWatchers();
  void triggerSync().then(() => refreshWatchers());

  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`[server] Port ${PORT} is already in use.`);
      process.exit(1);
    }
    throw error;
  });

  const shutdown = async () => {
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

start().catch(async (error) => {
  console.error('[server] Failed to start:', error);
  await disconnectDatabase();
  process.exit(1);
});
