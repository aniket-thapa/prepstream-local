import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { resolveActiveProfile } from '../utils/profile.js';

export const searchRouter = Router();

const searchQuerySchema = z.object({
  q: z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : ''),
    z.string().max(120),
  ),
});

searchRouter.get('/search', async (req, res) => {
  const parsed = searchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid search query',
      details: parsed.error.issues.map((issue) => issue.message),
    });
    return;
  }

  const query = parsed.data.q;
  if (!query) {
    res.json({ videos: [], playlists: [], notes: [], documents: [] });
    return;
  }

  const profile = await resolveActiveProfile(req);
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }

  const [videos, playlists, notes, documents] = await Promise.all([
    prisma.video.findMany({
      where: {
        AND: [
          {
            OR: [
              { title: { contains: query } },
              { fileName: { contains: query } },
              { playlist: { is: { title: { contains: query } } } },
              { playlist: { is: { teacher: { contains: query } } } },
              { playlist: { is: { subject: { contains: query } } } },
            ],
          },
          { playlist: { is: { rootFolder: { is: { isRemoved: false } } } } },
        ],
      },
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
      take: 8,
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.playlist.findMany({
      where: {
        AND: [
          {
            OR: [
              { title: { contains: query } },
              { subject: { contains: query } },
              { teacher: { contains: query } },
              { examTag: { contains: query } },
            ],
          },
          { rootFolder: { isRemoved: false } },
        ],
      },
      include: {
        videos: {
          select: { id: true, fileName: true, sortOrder: true },
          take: 50,
        },
      },
      take: 6,
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.bookmarkNote.findMany({
      where: {
        AND: [
          {
            profileId: profile.id,
            OR: [
              { title: { contains: query } },
              { content: { contains: query } },
              { video: { is: { title: { contains: query } } } },
            ],
          },
          {
            video: {
              is: { playlist: { is: { rootFolder: { is: { isRemoved: false } } } } },
            },
          },
        ],
      },
      include: {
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
      },
      take: 8,
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.studyDocument.findMany({
      where: {
        AND: [
          {
            OR: [
              { title: { contains: query } },
              { fileName: { contains: query } },
              { playlist: { is: { title: { contains: query } } } },
              { playlist: { is: { subject: { contains: query } } } },
            ],
          },
          { playlist: { is: { rootFolder: { is: { isRemoved: false } } } } },
        ],
      },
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
      take: 6,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  res.json({
    videos: videos.map((video) => ({
      id: video.id,
      title: video.title,
      fileName: video.fileName,
      durationSec: video.durationSec,
      playlistId: video.playlistId,
      playlistTitle: video.playlist.title,
      examTag: video.playlist.examTag,
      subject: video.playlist.subject,
      teacher: video.playlist.teacher,
      isMissing: video.isMissing,
    })),
    playlists: playlists.map((playlist) => {
      const sorted = [...playlist.videos].sort((a, b) =>
        a.fileName.localeCompare(b.fileName, undefined, {
          numeric: true,
          sensitivity: 'base',
        }),
      );
      return {
        id: playlist.id,
        title: playlist.title,
        examTag: playlist.examTag,
        subject: playlist.subject,
        teacher: playlist.teacher,
        videoCount: playlist.videos.length,
        isOnline: playlist.isOnline,
        firstVideoId: sorted[0]?.id ?? null,
      };
    }),
    notes: notes.map((note) => ({
      id: note.id,
      videoId: note.videoId,
      timestampSec: note.timestampSec,
      title: note.title,
      content: note.content,
      tag: note.tag,
      videoTitle: note.video.title,
      playlistTitle: note.video.playlist.title,
      subject: note.video.playlist.subject,
      examTag: note.video.playlist.examTag,
    })),
    documents: documents.map((doc) => ({
      id: doc.id,
      title: doc.title,
      fileName: doc.fileName,
      fileType: doc.fileType,
      playlistId: doc.playlistId,
      playlistTitle: doc.playlist.title,
      subject: doc.playlist.subject,
      examTag: doc.playlist.examTag,
    })),
  });
});
