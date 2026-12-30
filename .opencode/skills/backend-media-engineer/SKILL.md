---
name: Backend Media Engineer
description: Governs Express 5 APIs, Prisma SQLite WAL setup, BigInt serialization, HTTP 206 streaming, chokidar v4 watching, and safe ffmpeg/ffprobe execution. Use for all server code.
---

## Non-Negotiable Backend Patterns
1. **SQLite WAL Initialization (`server/src/db/prisma.ts`):**
   Run these PRAGMAs once on server startup via `$queryRawUnsafe` / `$executeRawUnsafe`:
   - `PRAGMA journal_mode = WAL;`
   - `PRAGMA busy_timeout = 5000;`
   - `PRAGMA foreign_keys = ON;`
2. **Prisma BigInt Serialization:**
   Never pass raw Prisma `Video` or `StudyDocument` objects directly to `res.json()` if they include `fileSizeBytes: BigInt`. Always map through a DTO helper converting `fileSizeBytes: Number(row.fileSizeBytes)`.
3. **Strict Path Traversal Guard (`pathSafety.ts`):**
   Before opening any file for streaming or PDF serving:
   - Look up the record in SQLite by ID.
   - Resolve `const resolved = path.resolve(filePath)` and verify it lies inside a registered `RootFolder.absPath` using `path.relative(rootAbs, resolved)` (must not start with `..` and must not be absolute).
4. **HTTP 206 Byte-Range Streaming (`streamRoutes.ts`):**
   - Support missing `Range` header cleanly AND `bytes=start-end` / `bytes=start-` headers (default chunk `2 * 1024 * 1024` bytes when `end` is omitted).
   - Always clamp `end = Math.min(end, fileSize - 1)`. Return `416 Range Not Satisfiable` if `start >= fileSize`.
   - Attach `req.on('close', () => stream.destroy())` so scrubbing never leaks file descriptors.
5. **Safe Child Process Execution (`mediaService.ts`):**
   - Check `ffmpeg` and `ffprobe` availability once on startup; degrade gracefully if missing.
   - ALWAYS use `execFile('ffprobe', [...args])` or `spawn('ffmpeg', [...args])`—NEVER `exec()` with string interpolation (breaks on Hindi characters, `#`, `%`, spaces, and parentheses).
   - For live transcoding (`/api/stream/transcode/:id`), kill the `ffmpeg` child process (`child.kill('SIGKILL')`) immediately inside `req.on('close')`.
   - Thumbnail generation MUST use a bounded async queue with `concurrency = 2`.
6. **chokidar v4 Compliance (`watcherService.ts`):**
   - Do NOT pass glob strings to `chokidar.watch()`. Pass exact folder paths and filter by `path.extname(filePath).toLowerCase()` inside handlers.
   - Enable `awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 500 }`.
7. **Sync & Rename Preservation (`syncService.ts`):**
   - Before syncing a root folder, check `fs.existsSync(root.absPath)`. If `false`, mark `RootFolder.isOnline = false` and abort missing-file sweeps.
   - Compute partial hash: `SHA256(sizeBytes + first 64KB + last 64KB)`. Re-link moved/renamed files by matching `fileHash` against missing records before inserting a new `Video`.