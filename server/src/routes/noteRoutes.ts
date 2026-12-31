import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const noteRouter = Router();

const noteTagSchema = z.enum(['FORMULA', 'DOUBT', 'REVISION', 'PYQ', 'TRICK']);

const createNoteSchema = z.object({
  videoId: z.string().trim().min(1, 'videoId is required'),
  timestampSec: z.number().finite().min(0, 'timestampSec must be non-negative'),
  title: z.string().trim().min(1, 'Title is required').max(200),
  content: z.string().max(20_000).optional().default(''),
  tag: noteTagSchema.optional().default('REVISION'),
});

const updateNoteSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty').max(200).optional(),
    content: z.string().max(20_000).optional(),
    tag: noteTagSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

const noteIdSchema = z.object({
  id: z.string().trim().min(1, 'Note id is required'),
});

const listNotesQuerySchema = z.object({
  videoId: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().optional(),
  ),
  playlistId: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().optional(),
  ),
  subject: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().max(120).optional(),
  ),
  examTag: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().max(120).optional(),
  ),
  tag: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().max(40).optional(),
  ),
  search: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().max(200).optional(),
  ),
  limit: z.preprocess((value) => {
    if (value === undefined || value === null || value === '') return 50;
    return typeof value === 'string' ? Number(value) : value;
  }, z.number().int().min(1).max(200)),
  offset: z.preprocess((value) => {
    if (value === undefined || value === null || value === '') return 0;
    return typeof value === 'string' ? Number(value) : value;
  }, z.number().int().min(0)),
});

const noteInclude = {
  video: {
    include: {
      playlist: {
        select: {
          id: true,
          title: true,
          examTag: true,
          subject: true,
          teacher: true,
        },
      },
    },
  },
} satisfies Prisma.BookmarkNoteInclude;

type NoteWithContext = Prisma.BookmarkNoteGetPayload<{ include: typeof noteInclude }>;

function toNoteDto(note: NoteWithContext) {
  return {
    id: note.id,
    videoId: note.videoId,
    timestampSec: note.timestampSec,
    title: note.title,
    content: note.content,
    tag: note.tag,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    videoTitle: note.video.title,
    videoFileName: note.video.fileName,
    durationSec: note.video.durationSec,
    playlistId: note.video.playlistId,
    playlistTitle: note.video.playlist.title,
    subject: note.video.playlist.subject,
    examTag: note.video.playlist.examTag,
    teacher: note.video.playlist.teacher,
    thumbnailVideoId: note.videoId,
  };
}

noteRouter.get('/notes', async (req, res) => {
  const parsed = listNotesQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid notes query',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const { videoId, playlistId, subject, examTag, tag, search, limit, offset } = parsed.data;
  const filters: Prisma.BookmarkNoteWhereInput[] = [
    { profileId: profile.id },
    {
      video: {
        is: { playlist: { is: { rootFolder: { is: { isRemoved: false } } } } },
      },
    },
  ];
  if (videoId) filters.push({ videoId });
  if (playlistId) filters.push({ video: { is: { playlistId } } });
  if (subject) filters.push({ video: { is: { playlist: { is: { subject } } } } });
  if (examTag) filters.push({ video: { is: { playlist: { is: { examTag } } } } });
  if (tag) filters.push({ tag: tag.toUpperCase() });
  if (search) {
    filters.push({
      OR: [
        { title: { contains: search } },
        { content: { contains: search } },
        { video: { is: { title: { contains: search } } } },
        { video: { is: { fileName: { contains: search } } } },
      ],
    });
  }

  const rows = await prisma.bookmarkNote.findMany({
    where: { AND: filters },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    skip: offset,
    take: limit,
    include: noteInclude,
  });

  res.json(rows.map(toNoteDto));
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

  const video = await prisma.video.findUnique({
    where: { id: parsed.data.videoId },
    include: { playlist: { select: { rootFolder: { select: { isRemoved: true } } } } },
  });
  if (!video || video.playlist.rootFolder.isRemoved) {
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

noteRouter.patch('/notes/:id', async (req, res) => {
  const parsedId = noteIdSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid note id' });
    return;
  }
  const parsed = updateNoteSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid note update',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const existing = await prisma.bookmarkNote.findFirst({
    where: {
      id: parsedId.data.id,
      profileId: profile.id,
      video: {
        is: { playlist: { is: { rootFolder: { is: { isRemoved: false } } } } },
      },
    },
    select: { id: true },
  });
  if (!existing) {
    throw new HttpError(404, 'Note not found');
  }
  const updated = await prisma.bookmarkNote.update({
    where: { id: existing.id },
    data: parsed.data,
    include: noteInclude,
  });
  res.json(toNoteDto(updated));
});

noteRouter.delete('/notes/:id', async (req, res) => {
  const parsedId = noteIdSchema.safeParse(req.params);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid note id' });
    return;
  }
  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const existing = await prisma.bookmarkNote.findFirst({
    where: { id: parsedId.data.id, profileId: profile.id },
    select: { id: true, videoId: true },
  });
  if (!existing) {
    throw new HttpError(404, 'Note not found');
  }
  await prisma.bookmarkNote.delete({ where: { id: existing.id } });
  res.json({ success: true, id: existing.id, videoId: existing.videoId });
});
