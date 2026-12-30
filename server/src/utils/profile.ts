import type { Request } from 'express';
import { prisma } from '../db/prisma.js';

/**
 * Resolves the active profile from the X-Profile-Id header, falling back to the
 * oldest profile (the seeded Default profile) when the header is absent or unknown.
 */
export async function resolveActiveProfile(req: Request) {
  const headerProfileId = req.header('X-Profile-Id')?.trim();
  if (headerProfileId) {
    const byHeader = await prisma.profile.findUnique({
      where: { id: headerProfileId },
    });
    if (byHeader) {
      return byHeader;
    }
  }

  return prisma.profile.findFirst({
    orderBy: { createdAt: 'asc' },
  });
}
