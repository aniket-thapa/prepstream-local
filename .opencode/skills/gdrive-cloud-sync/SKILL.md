---
name: Google Drive Cloud Sync
description: Governs Google OAuth 2.0, token refresh locking, selective Drive API v3 folder browsing & scoped diff sync, HTTP 206 streaming proxy, and offline fallback for PrepStream Local. Use for all Phase 6 work.
---

## Non-Negotiable Google Drive Engineering Rules
1. **Zero Heavy SDKs:** Use Node 22 native `fetch` for all Google OAuth and Drive API v3 calls. Never install `googleapis`.
2. **Strict Token Privacy:** NEVER return `accessToken`, `refreshToken`, or `clientSecret` in any Express response or server log.
3. **Token Refresh Concurrency Lock:** HTML5 video players fire parallel Range requests. Always guard OAuth token refresh inside an in-memory `Map<string, Promise<string>>` per `accountId` so concurrent requests share one refresh call.
4. **Node 22 Web Stream Piping (TypeScript Safe):**
   When piping `fetch` `response.body` into Express `res`:
   ```ts
   import { Readable } from 'node:stream';
   import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';

   const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
   req.on('close', () => {
     abortController.abort();
     nodeStream.destroy();
   });
   nodeStream.on('error', () => {
     if (!res.headersSent) res.status(502).end();
     else res.end();
   });
   nodeStream.pipe(res);

```

Always catch `AbortError` silently—it is normal whenever a user scrubs the video timeline.
5. **Byte-Range Clamping:** When a browser sends `Range: bytes=start-` (open-ended) for a `GDRIVE` video with known `fileSizeBytes > 0`, clamp `end = Math.min(start + 4 * 1024 * 1024 - 1, fileSizeBytes - 1)` before calling Drive API. This keeps seeking snappy and prevents multi-GB upstream reads.
6. **FFmpeg Live Transcode Header Formatting:** When passing OAuth headers to `ffmpeg` via `spawn`, ALWAYS use array arguments with trailing `\r\n`:
`['-headers', `Authorization: Bearer ${token}\r\n`, '-ss', String(startSec), '-i', driveAltMediaUrl, ...]`
And ALWAYS kill the child process on `req.on('close')`.
7. **Selective Folder Isolation:**

* NEVER query or sync the entire Google Drive. Only recurse inside registered `RootFolder.driveFolderId` subtrees.
* ALWAYS filter `chokidar` in `watcherService.ts` and local disk scans in `syncService.ts` to `sourceType === 'LOCAL'` so local watchers never attempt to watch `gdrive://` virtual paths.
* Always pass `supportsAllDrives=true&includeItemsFromAllDrives=true` on Drive API queries so Shared folders work seamlessly.

8. **History Preservation on Drive Updates:**
* Upsert synced Drive videos by `driveFileId` (never by title/filename).
* Never hard-delete missing Drive videos; mark `isMissing = true` so `VideoProgress`, `WatchHistory`, and `BookmarkNote` survive temporary folder moves or offline hiccups.


9. **Dev vs Prod OAuth Callback Redirect:**
After `/api/gdrive/callback` saves tokens, redirect to `${process.env.CLIENT_ORIGIN ?? ''}/settings?gdrive=connected` so it works on both Vite dev (`http://localhost:5173`) and single-port prod (`http://localhost:3456`).