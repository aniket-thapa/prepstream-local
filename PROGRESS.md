# PrepStream Local — Build Progress & Session Ledger

## Current Status
- **Active Phase:** Phase 2 Complete — ready for Phase 3
- **Last Completed Task:** Phase 2 sync engine, hash service, media pipeline, chokidar watcher, playlist APIs, and Courses & Playlists UI with edit modal and live TopBar sync indicator
- **Build Health:** `npm run typecheck` clean (server + client); `npm run build` clean; live HTTP smoke tests, watcher test, and Playwright E2E passed
- **Blocking Issues:** None

## Phase Checklist
### Phase 1: Foundation, Database & Folder Browser
- [x] Root npm workspaces + scripts (`dev`, `build`, `start`, `typecheck`)
- [x] `server/` Express 5 + TypeScript + Prisma SQLite schema + WAL init + Default Profile seeder
- [x] `GET /api/health`, `GET /api/fs/browse`, `/api/folders` CRUD
- [x] `client/` React 19 + Vite 6 + Tailwind v4 dark-only tokens + local `@fontsource` fonts + App Shell
- [x] `ServerFolderBrowserModal` + Settings page root-folder registration working end-to-end
- [x] Phase 1 verification passed (`tsc --noEmit` + live API smoke test)

### Phase 2: Folder Sync Engine, Natural Sort & Media Pipeline
- [x] `hashService.ts` (size + first 64KB + last 64KB partial SHA-256)
- [x] `naturalSort.ts` + `pathSafety.ts`
- [x] `mediaService.ts` (`ffprobe` metadata, codec compatibility check, bounded concurrency=2 `ffmpeg` thumbnail queue)
- [x] `syncService.ts` (recursive scan, rename/move hash recovery, PDF discovery, offline drive safety)
- [x] `watcherService.ts` (`chokidar` v4 + `awaitWriteFinish` + debounced re-sort)
- [x] `GET /api/folders/sync-status`, `/api/playlists`, `/api/playlists/:id` + Courses Page UI
- [x] Phase 2 verification passed (rename-preserves-ID test + natural sort test)

### Phase 3: Byte-Range Streaming & Custom YouTube Video Player
- [ ] `streamRoutes.ts` (HTTP 206 byte-range, live `ffmpeg` transcode fallback, thumbnail & PDF inline serve)
- [ ] `POST /api/videos/:id/optimize` background MP4 remux/transcode
- [ ] `CustomVideoPlayer` (0.25x-4.0x speeds, `preservesPitch`, per-playlist speed memory)
- [ ] Full YouTube keyboard shortcuts + center ripple feedback + A-B loop + timeline note ticks + auto-next overlay
- [ ] Watch Page layout (Default 2-col, Theater Mode `T`, Side-by-Side PDF split mode)
- [ ] Phase 3 verification passed (HTTP 206 curl check + 2x/3x/4x playback + clean stream teardown)

### Phase 4: History, Resume, LMS Features & Analytics
- [ ] `/api/progress` + `/api/progress/beacon` (`sendBeacon`) + 92% auto-complete + manual toggle
- [ ] Resume toast (`Resumed from MM:SS — Start Over`) + `WatchHistory` 30-min coalescing
- [ ] Home Page (`Continue Watching` hero, recent playlists, today goal strip)
- [ ] History Page (Today/Yesterday/Earlier, search, delete/clear)
- [ ] Dynamic Remaining Time Calculator (1x, 2x, active speed) on Cards & Watch Queue
- [ ] Timestamped Bookmark Notes (`N` hotkey) + Revision Hub Page (`/notes`)
- [ ] Custom Virtual Playlists + Watch Later + reordering
- [ ] Global Command Palette (`Ctrl+K`) + Analytics Page (streak, 90-day heatmap, subject breakdown)
- [ ] Phase 4 verification passed (tab-close resume test + zero console errors)

### Phase 5: LAN Sharing, Profiles, Portability & One-Click Launchers
- [ ] Local Profile Switcher (`X-Profile-Id`) + isolated history/notes per profile
- [ ] `networkService.ts` LAN IP detection + offline `qrcode` modal
- [ ] JSON Export/Import matched by `fileHash` + `fileName` fallback
- [ ] Single-port production build (`client` -> `server/public`, SPA fallback, `EADDRINUSE` browser reopen)
- [ ] `launch.sh`, `install-desktop-shortcut.sh`, `launch.bat`, `launch.command`, `Dockerfile`, `docker-compose.yml`
- [ ] Phase 5 verification passed (zero external network requests in DevTools + LAN stream verified)

## Architecture Decisions & Drift Log
- Pinned stable versions chosen for Phase 1: Express `5.3.0`, Prisma `6.19.3`, Zod `4.6.7`, React `19.3.1`, Vite `6.4.6`, Tailwind CSS `4.3.5` + `@tailwindcss/vite`, TypeScript `5.9.3`, TanStack Query `5.109.0`, Zustand `5.1.1`, React Router `7.18.8`, lucide-react `1.97.0`, fontsource `6.0.2`, tsx `4.23.18`, concurrently `9.2.1`.
- SQLite PRAGMAs run via `prisma.$queryRawUnsafe` in `server/src/db/prisma.ts`: `$executeRawUnsafe` fails on SQLite for `PRAGMA` statements that return rows (busy_timeout/foreign_keys).
- `DATA_DIR` resolves from server file location (`<repo>/data`) independent of process cwd; `ensureDataDirs()` creates `data/cache/thumbnails` at boot. `server/public/` is the Vite build output and is git-ignored.
- Global `GET /api/health` checks `ffmpeg -version` / `ffprobe -version` per request with a 2.5s timeout, reports LAN URL from first non-internal IPv4, and resolves active profile via `X-Profile-Id` fallback to seeded Default profile.
- `GET /api/fs/browse` requires absolute paths for browsing and lists OS roots when `path` is omitted (Windows drive letters + home; Linux `/`, home, `/media`, `/media/<user>`, `/mnt`, `/run/media/<user>`; macOS `/`, `/Users`, home, `/Volumes`). Hidden dirs and `node_modules`/`$RECYCLE.BIN`/`System Volume Information` are skipped.
- `POST /api/folders` validates `absPath` exists and is a directory; duplicate returns 409; DELETE only removes DB record (cascade to playlists) and never touches disk. DTOs live in `server/src/utils/dto.ts` (`BigInt` conversion helper in place for Phase 2).
- Phase 1 client has dark App Shell with placeholder pages for Courses/History/Notes/Analytics, disabled LAN/profile/search controls (future phases), and real working Settings folder registration via `ServerFolderBrowserModal`.
- Phase 2 pinned `chokidar` `4.0.3` in `server/package.json` (exact). `hashService.ts` hashes an 8-byte little-endian size marker + first 64KB + last 64KB (full file below 128KB). `pathSafety.ts` exports `isPathInside`, `resolveWithinRoot`, `findContainingRoot`, and `assertPathWithinRegisteredRoots` using `path.relative` checks.
- `mediaService.ts` runs `ffprobe`/`ffmpeg` via `execFile` argument arrays (no shell), checks binary availability on boot (and lazily if needed), degrades to container-based zero-duration metadata when unavailable, and processes thumbnails through a concurrency-2 queue. `thumbnailPath` stores `<videoId>.jpg`; files live in `data/cache/thumbnails/`. Browser-compatible containers: mp4/webm/m4v/mov; video: h264/vp8/vp9/av1; audio: aac/mp3/opus/vorbis/flac. Errors on corrupt files log a warning and store `durationSec = 0` without aborting sync.
- `syncService.ts` serializes background scans in a folder queue; every directory directly containing video files becomes a Playlist. Folder titles clean underscores; nested paths infer `examTag` from the top segment and `subject` from the parent segment (root `defaultExam`/`defaultSubject` override). Existing playlist metadata edits are preserved across rescans. Rename/move recovery matches by partial `fileHash` only against records whose old path is missing or vanished, keeping the Video ID and progress/notes/history. Docs attach to the nearest ancestor playlist folder. Offline roots set `RootFolder.isOnline = false`, all child playlists offline, and skip all missing-file sweeps.
- `watcherService.ts` watches online root paths exactly (no globs), filters extensions in JS, uses `awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 500 }`, debounces per folder 1000ms, and refreshes watchers after folder CRUD/rescan/startup. `GET /api/folders/sync-status` returns `{ isScanning, totalFiles, processedFiles, pendingThumbnails, currentItem }`; the last scan counts remain visible while idle. `POST /api/folders` triggers background sync; `POST /api/folders/rescan` accepts optional `{ folderId }`.
- Playlist APIs compute per-profile progress, completion percentage, remaining seconds, and speed-adjusted remaining seconds (`preferredSpeed` clamped 0.25–4 via PATCH). `GET /api/playlists` supports `examTag`, `subject`, `teacher`, `search`, `sort` (`recent|title|progress|remaining|videos`). `GET /api/playlists/:id` returns naturally sorted videos (with per-profile progress/noteCount) and documents.
- Client `CoursesPage` uses server-side filter queries with option lists derived from all playlists, dark `PlaylistCard` with progress bar/remaining-time badge, `EditPlaylistModal` PATCH flow, and `useRescanFolders`; TopBar shows live `Syncing x/y` pill via `useSyncStatus`; `useSyncCompletionInvalidation` refreshes folders/playlists when a scan finishes. Settings has a Rescan All button; HomePage links to Courses.

## Session Log
*(Append a new entry after every session using the format below)*
### Session 0 — Setup
- **Date:** YYYY-MM-DD
- **Goal:** Initialized control files (`AGENTS.md`, `PRD.md`, `PROGRESS.md`, skills).
- **Files Changed:** Control files only.
- **Verification:** N/A
- **Next Action:** Start Phase 1.

### Session 1 — Phase 1 Foundation, Database & Folder Browser
- **Date:** 2026-12-30
- **Goal:** Execute only Phase 1 of `PRD.md`: monorepo, Prisma/SQLite schema + seed, `/api/health`, `/api/fs/browse`, `/api/folders` CRUD, dark App Shell, Settings page with `ServerFolderBrowserModal`.
- **Files Created:**
  - Root: `package.json`, `.gitignore`, `data/.gitkeep`
  - Server: `server/package.json`, `server/tsconfig.json`, `server/prisma/schema.prisma`, `server/src/index.ts`, `server/src/config/env.ts`, `server/src/db/prisma.ts`, `server/src/db/seed.ts`, `server/src/routes/healthRoutes.ts`, `server/src/routes/fsRoutes.ts`, `server/src/routes/folderRoutes.ts`, `server/src/utils/{profile,dto,naturalSort,httpError}.ts`
  - Client: `client/package.json`, `client/tsconfig.json`, `client/vite.config.ts`, `client/index.html`, `client/src/main.tsx`, `client/src/App.tsx`, `client/src/styles/index.css`, `client/src/api/{client,types,hooks}.ts`, `client/src/store/uiStore.ts`, `client/src/components/layout/{TopBar,Sidebar,MainShell}.tsx`, `client/src/components/folders/ServerFolderBrowserModal.tsx`, `client/src/components/ui/{ConfirmDialog,PlaceholderPage}.tsx`, `client/src/pages/{HomePage,SettingsPage,CoursesPage,HistoryPage,RevisionHubPage,AnalyticsPage}.tsx`
  - Generated/build artifacts: `data/prepstream.db` (+ WAL), `server/dist/`, `server/public/`, `node_modules/`
- **Commands Run:**
  - `npm install` — 234 packages installed
  - `npm run setup` (`prisma generate` + `prisma db push`) — schema synced, DB created
  - `npm run typecheck` — server + client passed with 0 errors
  - `npm run build` — client Vite build into `server/public`, server `tsc` into `server/dist`, passed
  - `curl` smoke tests against `http://localhost:3456`: `/api/health` 200; `/api/fs/browse` 200 roots/path, 400 relative path, 404 missing path; `/api/folders` GET 200, POST 201 (Unicode path), duplicate 409, invalid 400, DELETE 200, missing DELETE 404; `/settings` SPA returned 200 HTML
  - Direct Prisma check: `journal_mode=wal`, `busy_timeout=5000`, `foreign_keys=1`, 1 profile, 1 AppState, 1 system `Watch Later` playlist
  - Playwright E2E: Settings empty state -> opened modal -> browsed `/tmp/opencode/PrepStream UI Test — प्रतिशत` -> selected folder -> chose SSC preset + subject -> added -> card rendered online with tags -> removed via confirm dialog -> disk folder unchanged; 0 console errors
  - Offline/dark scan: no external URLs in `client/index.html` or `client/src`; no light-mode/`dark:` classes
- **Known Notes:** Phase 2 sync/watcher/ffmpeg intentionally not built yet; root folders currently show 0 playlists/videos and "Scanned: Not scanned yet" until Phase 2. Server test process stopped; port 3456 free.
- **Next Action:** Start Phase 2 — `hashService.ts`, `pathSafety.ts`, `mediaService.ts`, `syncService.ts`, `watcherService.ts`, `GET /api/folders/sync-status`, playlist APIs, and Courses UI per `PRD.md`.

### Session 2 — Phase 2 Folder Sync Engine, Natural Sort & Media Pipeline
- **Date:** 2026-12-30
- **Goal:** Execute only Phase 2 of `PRD.md`: partial hashing, path safety, media probe/thumbnail queue, recursive sync with rename/move recovery and offline-drive safety, chokidar watcher, playlist APIs, Courses & Playlists UI, TopBar live sync indicator.
- **Files Created:**
  - Server: `server/src/services/{hashService,mediaService,syncService,watcherService}.ts`, `server/src/utils/pathSafety.ts`, `server/src/routes/playlistRoutes.ts`
  - Client: `client/src/utils/format.ts`, `client/src/components/playlist/{RemainingTimeBadge,PlaylistCard,EditPlaylistModal}.tsx`
- **Files Modified:**
  - Server: `server/package.json`, `package-lock.json` (`chokidar` 4.0.3 exact), `server/src/routes/folderRoutes.ts`, `server/src/index.ts`
  - Client: `client/src/api/{client,types,hooks}.ts`, `client/src/components/layout/TopBar.tsx`, `client/src/pages/{CoursesPage,SettingsPage,HomePage}.tsx`
- **Verification:**
  - `npm install chokidar@4.0.3 -w server --save-exact --offline` — pinned.
  - `npm run typecheck` — server + client 0 errors; `npm run build` — Vite client -> `server/public`, `tsc` server -> `server/dist`, passed.
  - Live built server (`node server/dist/index.js` on port 3456) with temporary fixture `/tmp/opencode/prepstream-p2-test`: sync inferred `SSC CGL / Quantitative Aptitude / Percentage By Gagan Sir` and `UPSC / Polity / Indian Constitution Basics`; natural sort returned `Lec 1`, `Lec 2`, `Lec 3`, `Lec 4`, `Lec 10` in order (including Hindi/Unicode filename); ffprobe read h264/aac/mp4 (compatible true), mkv marked compatible false, corrupt zero-byte mp4 stored duration 0 without crashing; JPEG thumbnails generated in `data/cache/thumbnails/`; nested `Notes/Formula Sheet.pdf` indexed as StudyDocument; `GET /api/folders/sync-status` returned expected shape/progress (`7/7`, pending 0).
  - Rename/move preservation test with distinct-hash fixture videos: renamed `Lec 1` and moved `Lec 10` into a new playlist folder, rescanned -> same Video IDs, `VideoProgress` (`lastPositionSec`/`isCompleted`) and `BookmarkNote` preserved and reattached correctly, playlist assignment updated.
  - Offline drive simulation: renamed root away + rescan -> root and all playlists `isOnline = false`, videos NOT marked missing; restored root + rescan -> online true.
  - PATCH tested (`teacher`, `preferredSpeed: 2`, `isPinned`), invalid speed 9 -> 400, missing playlist -> 404; remaining time recalculated (`remainingAtSpeedSec` halved); filters (`examTag`, `search`) returned correct subsets; detail endpoint returned natural video order and PDF docs.
  - Real-time watcher test on built server: added `Lec 2.mp4` while server running; auto-indexed within ~3.5s (`awaitWriteFinish` 2s + 1s debounce), playlist video count changed 1 -> 2 without manual rescan.
  - Playwright E2E (Chromium headless, built SPA): `/courses` showed 3 cards, remaining-time badges, TopBar `Idle`; edit modal changed teacher to `Gagan Sir UI` and speed to `1.5x`, persisted via API; exam filter `SSC CGL` -> 2 cards; search `Polity` -> 1 card; 0 console errors, 0 page errors, 0 external requests.
  - Graceful ffmpeg absence simulated with `PATH=/nonexistent`: availability `{ffmpeg:false,ffprobe:false}`, `probeVideo` fell back safely (`durationSec: 0`), thumbnail enqueue no-op queue `{pending:0,active:0}`.
  - `pathSafety` unit check: child inside root true; `/a/bc` prefix trick false; `../` traversal false; `resolveWithinRoot` null on escape.
  - Offline/dark scan: no `http(s)://`/CDN URLs in `client/index.html` or `client/src`; no `bg-white`/`text-black`/`dark:` classes.
  - Cleanup: unregistered test folder, deleted `/tmp/opencode/prepstream-p2-test`, cleared test thumbnails, verified DB baseline 0 folders/playlists/videos/docs; test server stopped; port 3456 free.
- **Known Notes:** Thumbnails exist on disk with `thumbnailPath = <videoId>.jpg`; serving them and PDFs arrives in Phase 3 (`/api/stream/thumb/:id`, `/api/stream/doc/:id`). Sync status retains last-scan totals while idle. Profile-specific progress uses the seeded `Default` profile via `X-Profile-Id` fallback.
- **Next Action:** Start Phase 3 — `streamRoutes.ts` HTTP 206 byte-range streaming, live `ffmpeg` fragmented MP4 transcode fallback, thumbnail/PDF serving, optimize-to-MP4 job, and `CustomVideoPlayer` + Watch Page per `PRD.md`.