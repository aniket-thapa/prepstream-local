import { PrismaClient } from '@prisma/client';
import { ensureDataDirs } from '../config/env.js';

export const prisma = new PrismaClient();

/**
 * Applies required SQLite PRAGMAs on boot.
 * WAL avoids reader/writer lock contention, busy_timeout retries transient locks,
 * and foreign_keys enforces cascade deletes.
 */
export async function initDatabase(): Promise<void> {
  ensureDataDirs();

  await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
  await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
  await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
