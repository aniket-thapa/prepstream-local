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

/**
 * Resolves a profile from an explicit id (e.g. sendBeacon payload, since
 * navigator.sendBeacon cannot set custom headers) before falling back to the
 * X-Profile-Id header / default profile.
 */
export async function resolveProfileForRequest(req: Request, preferredProfileId?: string | null) {
  const candidate = preferredProfileId?.trim();
  if (candidate) {
    const byId = await prisma.profile.findUnique({ where: { id: candidate } });
    if (byId) {
      return byId;
    }
  }
  return resolveActiveProfile(req);
}
