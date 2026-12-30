import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const noteRouter = Router();

const createNoteSchema = z.object({
  videoId: z.string().trim().min(1, 'videoId is required'),
  timestampSec: z.number().finite().min(0, 'timestampSec must be non-negative'),
  title: z.string().trim().min(1, 'Title is required').max(200),
  content: z.string().max(20_000).optional().default(''),
  tag: z.enum(['FORMULA', 'DOUBT', 'REVISION', 'PYQ', 'TRICK']).optional().default('REVISION'),
});

noteRouter.post('/notes', async (req, res) => {
  const parsed = createNoteSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid note payload',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const video = await prisma.video.findUnique({ where: { id: parsed.data.videoId } });
  if (!video) {
    throw new HttpError(404, 'Video not found');
  }

  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const maxTimestamp =
    video.durationSec > 0 ? Math.max(0, video.durationSec) : Number.MAX_SAFE_INTEGER;
  const timestampSec = Math.min(Math.max(0, parsed.data.timestampSec), maxTimestamp);

  const note = await prisma.bookmarkNote.create({
    data: {
      profileId: profile.id,
      videoId: video.id,
      timestampSec,
      title: parsed.data.title,
      content: parsed.data.content,
      tag: parsed.data.tag,
    },
  });

  res.status(201).json({
    id: note.id,
    videoId: note.videoId,
    timestampSec: note.timestampSec,
    title: note.title,
    content: note.content,
    tag: note.tag,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  });
});
