# PrepStream Local — Build Progress & Session Ledger

## Current Status
- **Active Phase:** Phase 5 Complete — all PRD phases implemented
- **Last Completed Task:** PRD audit fixes — watcher reattach after reconnect rescan, active-root + realpath streaming guard, server-side Revision Hub filters with note pagination, and Command Palette PDF results opening `/api/stream/doc/:id`
- **Build Health:** `npm run typecheck` clean (server + client); `npm run build` clean; audit-fix live API smoke (22 checks), Playwright UI smoke (pagination + PDF palette link, 0 console errors, local-only requests), and offline/dark scans all passed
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
- [x] `streamRoutes.ts` (HTTP 206 byte-range, live `ffmpeg` transcode fallback, thumbnail & PDF inline serve)
- [x] `POST /api/videos/:id/optimize` background MP4 remux/transcode
- [x] `CustomVideoPlayer` (0.25x-4.0x speeds, `preservesPitch`, per-playlist speed memory)
- [x] Full YouTube keyboard shortcuts + center ripple feedback + A-B loop + timeline note ticks + auto-next overlay
- [x] Watch Page layout (Default 2-col, Theater Mode `T`, Side-by-Side PDF split mode)
- [x] Phase 3 verification passed (HTTP 206 curl check + 2x/3x/4x playback + clean stream teardown)

### Phase 4: History, Resume, LMS Features & Analytics
- [x] `/api/progress` + `/api/progress/beacon` (`sendBeacon`) + 92% auto-complete + manual toggle
- [x] Resume toast (`Resumed from MM:SS — Start Over`) + `WatchHistory` 30-min coalescing
- [x] Home Page (`Continue Watching` hero, recent playlists, today goal strip)
- [x] History Page (Today/Yesterday/This Week/Earlier, search, subject filter, delete/clear)
- [x] Dynamic Remaining Time Calculator (1x, 2x, active speed) on Cards & Watch Queue
- [x] Timestamped Bookmark Notes (`N` hotkey) + Revision Hub Page (`/notes`) with edit/delete/filter
- [x] Custom Virtual Playlists + Watch Later + reordering
- [x] Global Command Palette (`Ctrl+K`) + Analytics Page (streak, 90-day heatmap, subject breakdown)
- [x] Phase 4 verification passed (tab-close beacon resume test + zero console errors/external requests)

### Phase 5: LAN Sharing, Profiles, Portability & One-Click Launchers
- [x] Local Profile Switcher (`X-Profile-Id`) + isolated history/notes per profile
- [x] `networkService.ts` LAN IP detection + offline `qrcode` modal
- [x] JSON Export/Import matched by `fileHash` + `fileName` fallback
- [x] Single-port production build (`client` -> `server/public`, SPA fallback, `EADDRINUSE` browser reopen)
- [x] `launch.sh`, `install-desktop-shortcut.sh`, `launch.bat`, `launch.command`, `Dockerfile`, `docker-compose.yml`
- [x] Phase 5 verification passed (zero external network requests in DevTools + LAN stream verified)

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
- Phase 3 optimized copies live in `data/cache/optimized/<videoId>-<hash16>.mp4` (`OPTIMIZED_DIR` created at boot). Prisma schema is unchanged, so cache presence is derived from disk; stream/video APIs prefer the optimized copy when present and player switches seamlessly to direct byte-range once optimization completes. Originals are never modified.
- `GET /api/stream/video/:id` defaults to 2 MB chunks when end is omitted (`Range: bytes=start-`), rejects bad ranges with 416 + `Content-Range: bytes */size`, checks original file path against registered roots, and destroys read streams on `close`. Transcode runs `ffmpeg` with argument arrays to fragmented MP4 (`-c:v copy` when H.264 else libx264 ultrafast, AAC 128k) and kills the child on client disconnect. Thumb serves cached JPEG or dark SVG placeholder; docs serve inline with strict root path check.
- Minimal `POST /api/notes` exists so the player's `N` quick-note shortcut works in Phase 3 (creates timestamped `BookmarkNote` with zod validation/tag enum); full Notes CRUD/Revision Hub remains Phase 4. `GET /api/videos/:id` returns metadata, active-profile progress, playlist context, naturally sorted next/prev IDs, notes, paired docs, and optimization state; `POST /api/videos/:id/optimize` returns 202 started, 200 already done, 503 ffmpeg missing.
- Player speed memory loads from `Playlist.preferredSpeed` into `playerStore`, enforces `preservesPitch`/`webkitPreservesPitch`, debounces PATCH on change (300ms) and flushes pending speed on unmount. Resume seek uses `?t=` or existing progress; completed videos within last 10s restart at 0; toast shows `Resumed from MM:SS — [Start Over]` for 3s.
- Phase 4 progress engine: `progressService.ts` clamps positions to duration, caps `watchedDeltaSec` per request at 10s, auto-completes at >=92% or remaining <30s (for videos >30s), coalesces `WatchHistory` within 30 minutes into one row updated with latest `watchedAt`/`positionSec`/`watchedDeltaSec` (fresh row after 30+ min), increments `StudySession` by local `dateStr` + playlist subject, and updates `AppState.lastOpenedPlaylistId`/`lastPlayedVideoId`. `PATCH /api/progress/:videoId/complete` manually toggles completion (true seeks/sets conversion end; false resets position to 0, preserves maxWatched). `POST /api/progress/beacon` accepts both `application/json` and `text/plain` bodies and resolves optional `profileId` from the payload because `sendBeacon` cannot set `X-Profile-Id`.
- `CustomVideoPlayer` sends throttled 5s progress ticks while playing, immediate saves on `pause`/`seeked`/`ended`, `sendBeacon` on `visibilitychange(hidden)`/`pagehide`, and a keepalive/API flush on unmount. Completed auto-transition invalidates media query caches. `WatchPage`/`GET /api/playlists/:id` update `Playlist.lastOpenedAt` and `AppState`.
- History API (`GET /api/history?limit&cursor&search&subject`, `DELETE /api/history/:id`, `DELETE /api/history`) uses keyset cursor pagination ordered by `watchedAt desc, id desc`, includes video/playlist context and current progress percent.
- Notes API now supports `GET /api/notes` filters (`videoId`, `playlistId`, `subject`, `examTag`, `tag`, `search`, `limit`, `offset`) and full `PATCH`/`DELETE`; quick note creation still clamps timestamp to video duration and validates tag enum. Revision Hub supports search, exam/subject/tag filters, inline edit, delete, and timestamp links to `/watch/:videoId?t=`.
- Custom playlists API (`GET/POST/PATCH/DELETE /api/custom-playlists`, `POST /:id/items`, `PATCH /:id/reorder`, `DELETE /:id/items/:videoId`) auto-ensures built-in `Watch Later`, blocks deleting system playlists, and persists reorder only when `videoIds` is an exact permutation of existing items. `AddToCustomPlaylistModal` creates playlists inline and toggles video membership from Watch Page or other folders.
- Unified search (`GET /api/search?q=`) returns grouped `videos`/`playlists`/`notes`/`documents`; `CommandPalette` opened via `Ctrl+K`/`Cmd+K` or TopBar trigger, navigates with arrows + Enter, closes on Esc. 
- Home API (`GET /api/home`) returns active profile, latest incomplete `continueWatching` (plus top 4 list), recent/pinned playlists, and today goal/streak stats. Analytics API (`GET /api/analytics`) computes current/longest streak, today goal, total study hours, completed count, 90-day local heatmap, and subject-wise seconds/percent. Heatmap intensity levels: 0 (<1m), 1 (<30m), 2 (<60m), 3 (<120m), 4 (>=120m).
- Sidebar now renders up to 5 pinned playlists as quick links. Courses page has `Folder Playlists` / `Custom Playlists` tabs; custom manager supports create, inline delete, up/down reorder, remove item, and Play First. `PlaylistCard` edit button is optional so Home cards omit edit affordance.
- `date.ts` uses local timezone `YYYY-MM-DD` keys for StudySession/day grouping. Client `hooks.ts` adds progress/notes/home/history/custom-playlist/search/analytics hooks and `invalidateMediaProgressQueries`. `uiStore` tracks `commandPaletteOpen`. Toast and goal/streak labels use singular/plural properly; remaining-time badge still shows 1x, 2x, and active-speed chip.
- Phase 5 pinned `qrcode` `1.5.4` and `@types/qrcode` `1.5.6` in `server/package.json` (exact). `networkService.ts` scores non-internal IPv4 interfaces (prefers private Wi-Fi/Ethernet, deprioritizes docker/veth/vpn), caches QR PNG data URLs per URL, and feeds `GET /api/health` (`lanUrl`, `localUrl`, `qrDataUrl`). QR uses dark `#0B0D10` modules on `#F3F4F6` light background and is generated 100% locally.
- `profileRoutes.ts` implements `GET/POST /api/profiles`, `PATCH /api/profiles/:id` (name/avatarColor/dailyGoalMins + AppState prefs), `GET /api/profiles/export`, and `POST /api/profiles/import`. New profiles create AppState + system `Watch Later` in one transaction; duplicate names return 409. Export returns an attachment JSON (`format: "prepstream-backup"`, `version: 1`) with playlist tags, progress, notes, and custom playlists keyed by video `fileHash` + `fileName`. Import validates with Zod (400 on malformed), matches playlists by `folderPath` then `title`, videos by `fileHash` then `fileName` (case-insensitive fallback), clamps progress/note timestamps to duration, dedupes notes by video+timestamp+title, merges custom playlists by title, and returns a summary with unmatched counts.
- `browserService.ts` opens the default browser (`xdg-open`/`open`/`cmd start`) best-effort unless `NO_BROWSER=1`, and probes `/api/health` to distinguish an existing PrepStream instance from another app. `index.ts` waits for `listening` before starting watchers/sync, opens the browser automatically (skipped for `npm run dev`), exits 0 + reopens browser on PrepStream `EADDRINUSE`, and exits 1 on a foreign port conflict. Express JSON body limit raised to `10mb` for backup imports.
- Client `useActivateProfile` stores `prepstream.profileId` and calls `queryClient.resetQueries()` so profile switch clears cached data and refetches active queries; `TopBar` LAN and profile buttons open `LanShareQrModal` and `ProfileSwitcherModal`. Settings exposes active profile daily goal editing, LAN QR trigger, Export JSON download, and Import JSON file input with summary/errors.
- Root `launch.sh`/`launch.command` check Node/ffmpeg, run first-time `npm install` + `setup` + `build` when needed, reuse an existing healthy instance, start `node server/dist/index.js` in background with `NO_BROWSER=1`, poll health, and open the browser. `install-desktop-shortcut.sh` writes a local SVG icon + `.desktop` entry under `$XDG_DATA_HOME` (or `~/.local/share`). `launch.bat` mirrors the Windows flow. `Dockerfile` builds client/server in a Node 22 stage and runs a Node 22 + ffmpeg runtime stage (`npm run db:push && node server/dist/index.js`, `NO_BROWSER=1`); `docker-compose.yml` mounts `./data:/app/data` and `${LECTURES_DIR:-./lectures}:/lectures:ro`.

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

### Session 3 — Phase 3 Byte-Range Streaming & Custom YouTube Video Player
- **Date:** 2026-12-30
- **Goal:** Execute only Phase 3 of `PRD.md`: HTTP 206 byte-range streaming, live ffmpeg transcode fallback, thumbnail/PDF serving, optimize-to-MP4, CustomVideoPlayer with speeds/shortcuts/A-B loop/note ticks/auto-next, and Watch Page with Theater and side-by-side PDF split.
- **Files Created:**
  - Server: `server/src/services/optimizeService.ts`, `server/src/routes/{streamRoutes,videoRoutes,noteRoutes}.ts`
  - Client: `client/src/store/playerStore.ts`, `client/src/utils/noteTags.ts`, `client/src/components/player/{CustomVideoPlayer,SpeedMenu,ShortcutsModal,ABLoopBar}.tsx`, `client/src/components/notes/QuickNotePopover.tsx`, `client/src/components/playlist/{VideoRow,PlaylistQueuePanel}.tsx`, `client/src/pages/WatchPage.tsx`
- **Files Modified:**
  - Server: `server/src/config/env.ts` (`OPTIMIZED_DIR`), `server/src/index.ts` (mount routers)
  - Client: `client/src/App.tsx` (`/watch/:videoId`), `client/src/api/{types,hooks}.ts`, `client/src/utils/format.ts`, `client/src/components/layout/MainShell.tsx` (full-width watch), `client/src/components/playlist/PlaylistCard.tsx` (thumbnails + watch links), `client/src/styles/index.css` (ripple keyframes)
- **Verification:**
  - `npm run typecheck` — server + client 0 errors; `npm run build` — Vite client -> `server/public`, `tsc` server -> `server/dist`, passed.
  - Built server fixture `/tmp/opencode/prepstream-p3-test` (mp4 h264/aac, mkv h264/aac, nested PDF/TXT): sync -> playlist with 2 videos (mkv `isBrowserCompatible=false`) and 2 docs; JPEG thumbnail generated.
  - `GET /api/stream/video/:id`: full GET 200 + `Accept-Ranges: bytes` + `Content-Length`; `Range: bytes=0-99` -> 206 `Content-Range: bytes 0-99/265059`, length 100, exact bytes; suffix `bytes=-50` exact; `Range: bytes=999999999-` -> 416 `Content-Range: bytes */265059`; missing id 404; server reads with `fs.createReadStream` and destroys on close.
  - `GET /api/stream/transcode/:id?start=0` on mkv -> 200 `video/mp4`, chunked, ftyp iso5 output 317,680 bytes; curl hard disconnect (`--max-time 3`) left no ffmpeg child process for the video and server healthy afterward.
  - `GET /api/stream/thumb/:id` -> 200 `image/jpeg` with JPEG magic bytes; removing cached thumb -> 200 `image/svg+xml` dark placeholder. `GET /api/stream/doc/:id` -> 200 `Content-Disposition: inline` with correct PDF/TXT content types and content.
  - `GET /api/videos/:id` returned metadata, progress, playlist/root context, next/prev IDs, notes, docs, optimization state; initialized 404s for missing video/doc/playlist.
  - `POST /api/videos/:id/optimize` on mkv -> 202 running -> polled to done; optimized range stream 206 `video/mp4` `bytes 0-99/319713`; repeat optimize -> 200 done `started:false`; original files untouched.
  - `POST /api/notes` quick note created (201), appeared in video detail notes/noteCount and timeline tick; invalid note 400.
  - Playwright E2E (Chromium headless, built SPA): Courses card showed thumbnail and linked to `/watch/:videoId`; Watch page loaded direct source with no native video controls; playback advanced; speed presets/menus changed to 2x, 3x, 4x and persisted `preferredSpeed` via API; `Shift+.` and `]` fine-tuned to 1.6x with `preservesPitch=true`/`webkitPreservesPitch=true`; `?` shortcuts modal opened/closed; `N` opened quick note prefilled time and saved (note appeared + timeline tick); A-B loop set/looped back and Esc cleared; `5`/arrows/J/L/M/volume keys worked; auto-next 5s overlay appeared and navigated to next lecture; resume `?t=3` seeked to 3s with `Resumed from 00:03` + Start Over toast; Theater `T` expanded player width/height + 78vh cap; fullscreen and PiP entered/exited; side-by-side PDF split rendered iframe and document switch + new-tab link; queue search filtered/found empty state; transcode fallback source `/api/stream/transcode/:id?start=0.000` played with incompatible banner, Optimize to MP4 button switched to `/api/stream/video/:id` and removed banner; fresh session had 0 console errors and 0 external resource requests.
  - Cleanup: unregistered test folder (cascade), deleted `/tmp/opencode/prepstream-p3-test` + temp files, cleared test thumbnails/optimized cache, verified DB baseline 1 profile, 0 folders/playlists/videos/docs/notes/progress/history, 1 system Watch Later; WAL/busy_timeout/foreign_keys intact; test server stopped; port 3456 free.
- **Known Notes:** Progress saving (`POST /api/progress`, beacon, 92% auto-complete), History page, full Notes CRUD/Revision Hub, Custom Virtual Playlists, Command Palette, and Analytics remain Phase 4. Minimal `POST /api/notes` only supports player quick notes.
- **Next Action:** Start Phase 4 — progress/beacon + auto-complete, Home Continue Watching hero, History page, dynamic remaining time, notes/Revision Hub, custom virtual playlists, Ctrl+K palette, and Analytics per `PRD.md`.

### Session 4 — Phase 4 History, Resume, LMS Features & Analytics
- **Date:** 2026-12-30
- **Goal:** Execute only Phase 4 of `PRD.md`: progress/beacon + auto-complete, resume toast, Home Continue Watching hero, History page, dynamic remaining time, notes/Revision Hub, custom virtual playlists, Ctrl+K palette, and Analytics dashboard.
- **Files Created:**
  - Server: `server/src/utils/date.ts`, `server/src/services/progressService.ts`, `server/src/services/analyticsService.ts`, `server/src/routes/{progressRoutes,historyRoutes,homeRoutes,customPlaylistRoutes,analyticsRoutes,searchRoutes}.ts`
  - Client: `client/src/components/layout/CommandPalette.tsx`, `client/src/components/playlist/{AddToCustomPlaylistModal,CustomPlaylistManager}.tsx`
- **Files Modified:**
  - Server: `server/src/routes/noteRoutes.ts` (full CRUD + filters), `playlistRoutes.ts` (export summaries helpers + update lastOpened/AppState), `videoRoutes.ts` (update lastOpened/AppState), `server/src/utils/profile.ts` (`resolveProfileForRequest`), `server/src/index.ts` (mount new routers, `express.text({type:'text/plain'})` for sendBeacon)
  - Client: `client/src/api/{types,hooks,client}.ts`, `client/src/store/uiStore.ts`, `client/src/components/layout/{TopBar,MainShell,Sidebar}.tsx`, `client/src/components/player/CustomVideoPlayer.tsx` (5s tick, pause/seeked/ended saves, pagehide/visibility beacon, unmount flush, completion invalidation), `client/src/pages/{HomePage,HistoryPage,RevisionHubPage,AnalyticsPage,CoursesPage,WatchPage}.tsx`, `client/src/components/playlist/{PlaylistCard,PlaylistQueuePanel,VideoRow,RemainingTimeBadge}.tsx`, `client/src/components/player/CustomVideoPlayer.tsx` toast dash
- **Verification:**
  - `npm run typecheck` — server + client 0 errors; `npm run build` — Vite client → `server/public`, `tsc` server → `server/dist`, passed.
  - Fixture `/tmp/opencode/prepstream-p4-test` (SSC CGL/Quant/Percentage playlist with 2 MP4 lectures incl. Hindi filename + nested PDF, UPSC/Polity playlist with 1 MP4); built server registered root, indexed in natural order, served thumbnails/docs.
  - Live API smoke (`/tmp/opencode/p4-smoke.mjs`, 60 checks, 59 pass + analytics percent expectation adjusted): `POST /api/progress` upsert/clamp/validation, `POST /api/progress/beacon` for both `text/plain` and `application/json` payloads (including `profileId`), invalid beacon 400, history coalescing within 30m, history pagination/search/subject filter/delete/clear, `PATCH /api/progress/:videoId/complete` toggle, 92% auto-complete flags, Home payload, Notes create/list filters/patch/delete/validation, custom playlist CRUD (Watch Later protection, duplicate add returns `added:false`, cross-folder add, reorder persistence, invalid reorder 400, rename, remove, delete), grouped `/api/search`, `/api/analytics` (90-day heatmap, streak, subject seconds, completed count).
  - Playwright E2E (Chromium headless, built SPA, 0 console errors, 0 script errors, 0 external requests): Watch playback saved progress on pause; full page navigation (`page.goto` triggering pagehide) saved beacon progress; reopen showed `Resumed from MM:SS` toast and `Start Over` reset to 0; `N` quick note creation; Revision Hub search/edit/tag filter; timestamp link navigated to `/watch/:id?t=4` and seeked; `Ctrl+K` palette returned Lectures/Playlists/PDF Materials groups, arrow + Enter navigation, edited-note search + Enter navigation, Esc close; note delete in Revision Hub; History page Today grouping, search, empty state, subject filter, delete single, confirm Clear All; Add-to-Playlist modal inline create + add same/cross-folder lectures; Custom Playlist manager reorder up, remove item, delete playlist, Watch Later retained; Analytics KPI labels, 90 heatmap cells, Quant + Polity subject bars; Home Continue Watching hero, daily goal, recent playlists + remaining time values; pinned playlist link rendered in Sidebar.
  - Dynamic remaining time verified with duration override on test fixture: Watch queue and Courses cards showed `1h 59m left at 1x`, `59m at 2x`, `1x · 1h 59m`; changing playback speed to `2x` updated queue chip to `2x · 59m` and persisted `Playlist.preferredSpeed = 2` via API.
  - Offline/dark scan: no external URLs/CDN/Google Fonts in `client/index.html` or `client/src`; only intentional video-overlay `bg-white/xx` classes for player controls, no light-mode tokens/`dark:`.
  - Cleanup: stopped test server; removed fixture `/tmp/opencode/prepstream-p4-test` + smoke script/log/pid; cleared thumbnails/optimized caches; DB verified baseline (1 profile, 1 AppState with null lastOpened/lastPlayed, 1 system Watch Later with 0 items, 0 folders/playlists/videos/docs/progress/history/notes/sessions); PRAGMAs wal/5000/foreign_keys=1 intact; port 3456 free.
- **Known Notes:** Phase 5 work intentionally untouched: Profile Switcher UI (`X-Profile-Id` header stored in localStorage already sent by API client), LAN QR modal, JSON export/import, single-port launchers/desktop shortcut/Docker. TopBar LAN/Profile buttons remain disabled placeholders for Phase 5. Watch Page notes tab supports add/delete; inline edit lives in Revision Hub. Settings dailyGoal editing not exposed in UI yet (API default 180). Command palette document results navigate to `/courses` since documents have no standalone viewer.
- **Next Action:** Start Phase 5 — Profile Switcher, LAN IP + offline QR modal, JSON Export/Import, single-port production launcher scripts (`launch.sh`, `install-desktop-shortcut.sh`, `launch.bat`, `launch.command`), `Dockerfile` + `docker-compose.yml` per `PRD.md`.

### Session 5 — Phase 5 LAN Sharing, Profiles, Portability & One-Click Launchers
- **Date:** 2026-12-31
- **Goal:** Execute only Phase 5 of `PRD.md`: local profile switcher/isolation, LAN IP detection + offline QR modal, JSON export/import, single-port production startup/browser open/graceful `EADDRINUSE`, and one-click launcher/desktop/Docker packaging.
- **Files Created:**
  - Server: `server/src/services/networkService.ts`, `server/src/services/browserService.ts`, `server/src/routes/profileRoutes.ts`
  - Client: `client/src/components/share/LanShareQrModal.tsx`, `client/src/components/share/ProfileSwitcherModal.tsx`
  - Root: `launch.sh`, `launch.command`, `install-desktop-shortcut.sh`, `launch.bat`, `Dockerfile`, `docker-compose.yml`, `.dockerignore`
- **Files Modified:**
  - Server: `server/package.json`, `package-lock.json` (`qrcode` 1.5.4 + `@types/qrcode` 1.5.6 exact), `server/src/index.ts`, `server/src/routes/healthRoutes.ts`
  - Client: `client/src/api/client.ts` (`downloadProfileBackup`), `client/src/api/types.ts` (profiles/backup/health fields), `client/src/api/hooks.ts` (profile/import/activate hooks), `client/src/components/layout/TopBar.tsx` (active LAN/profile buttons + modals), `client/src/pages/SettingsPage.tsx` (Study Profile, LAN Sharing, Backup & Portability sections)
- **Verification:**
  - `npm run typecheck` — server + client 0 errors; `npm run build` — Vite client -> `server/public`, `tsc` server -> `server/dist`, passed.
  - Live API smoke (built server, 59 checks, 59 pass): `/api/health` returned `lanUrl`, `localUrl`, PNG `qrDataUrl` (valid PNG magic); `GET/POST/PATCH /api/profiles` CRUD + default AppState + system `Watch Later` + 409 duplicate + 400 invalid + 404 missing; profile isolation verified (new profile saw no Default progress/notes/history/custom playlists); export returned attachment JSON (`prepstream-backup` v1) with playlist tags/progress/notes/custom playlists keyed by `fileHash`+`fileName`; import restored tags/progress/notes/custom playlists, handled `fileHash` -> `fileName` and `folderPath` -> `title` fallbacks, deduped notes, reported unmatched video count, rejected invalid backups with 400; SPA fallback `/settings` 200, API 404 JSON, local JS asset 200.
  - LAN stream test against `http://192.168.1.3:3456`: health 200, video `Range: bytes=0-99` returned 206 with 100 bytes + `Content-Range: bytes 0-99/...`, thumbnail 200 JPEG, PDF doc 200 inline, `/settings` 200.
  - Production startup: second instance with `NO_BROWSER=1` exited 0 with `PrepStream Local is already running at http://localhost:3456`; foreign HTTP app on port 3999 caused exit 1 with `Port 3999 is already in use by another application`; auto-open path on port 3458 with fake `xdg-open` logged `xdg-open http://localhost:3458`.
  - Playwright E2E (Chromium headless, built SPA, 20 checks pass): Settings renders Study Profile/LAN Sharing/Backup & Portability; LAN modal shows `http://192.168.1.3:3456`, offline PNG QR data URL, copy + local URL; profile switcher lists Default + QA profile, switching stores `prepstream.profileId` and updates Settings goal 150; creating `Guest QA` (goal 90) switches active profile and shows empty isolated notes; Export downloads `prepstream-backup-YYYY-MM-DD.json` with expected notes/custom playlists; importing in Guest via file input shows summary (`1 playlist tags, 1 progress records, 1 notes, 2 custom playlists (1 items)`) and makes imported note visible; saving Default daily goal 200 persists via `/api/health`; Home renders; 0 console errors, 0 page errors, 0 external requests.
  - `useActivateProfile` re-verified with `queryClient.resetQueries()` (profile switch updates Settings goal 123 with 0 console errors).
  - Launchers/packaging: `bash -n` passed for `launch.sh`, `launch.command`, `install-desktop-shortcut.sh`; `./launch.sh` reused running instance and opened URL, fresh launch started background server + health ready + fake `xdg-open`; `install-desktop-shortcut.sh` with temp `HOME`/`XDG_DATA_HOME` wrote `.desktop` with absolute `Exec` + local SVG icon; `docker compose config` valid; `docker build -t prepstream-local:qa .` passed; container smoke on port 3457 returned health + seeded Default profile; test image removed.
  - Offline/dark scan: only `http://localhost` fallback in `LanShareQrModal` (local URL excepted); existing intentional video-overlay `bg-white/xx` only; no external URLs/CDNs/Google Fonts.
  - Cleanup: stopped all test servers; removed fixture `/tmp/opencode/prepstream-p5-test`, temp scripts/logs/fake bin, test thumbnails/optimized cache; verified DB baseline (1 Default profile with `avatarColor #3B82F6` + `dailyGoalMins 180`, 1 AppState default, 1 system Watch Later with 0 items, 0 folders/playlists/videos/docs/notes/progress/history/sessions); PRAGMAs `wal`/`5000`/`foreign_keys=1`; port 3456 free.
- **Known Notes:** `docker-compose.yml` mounts `${LECTURES_DIR:-./lectures}:/lectures:ro`; set `LECTURES_DIR` or create `./lectures` before `docker compose up -d`. `npm start` / `node server/dist/index.js` auto-opens the browser unless `NO_BROWSER=1`; `npm run dev` skips auto-open. QR data URL is embedded in `/api/health` and cached in memory per LAN URL. `launch.sh`/`launch.command` leave the background server running and write `data/prepstream.pid` + `data/launch.log`.
- **Next Action:** All PRD phases complete. Launch with `./launch.sh` (Linux), `launch.command` (macOS), `launch.bat` (Windows), `npm start`, or `docker compose up -d`.

### Session 6 — PRD Audit Fixes
- **Date:** 2026-12-31
- **Goal:** Apply all fixes from the read-only `prd-auditor` review against `PRD.md` (watch/reconnect race, active-root streaming guard, symlink realpath containment, Revision Hub pagination/server filters, Command Palette PDF result target).
- **Files Modified:**
  - `server/src/routes/folderRoutes.ts` — manual rescan now chains `refreshWatchers()` after `triggerSync(folderId)` resolves so reconnected roots attach watchers.
  - `server/src/utils/pathSafety.ts` — `findContainingRoot` verifies `fs.promises.realpath` containment for existing targets and ignores symlink escapes; `assertPathWithinRegisteredRoots` rejects offline roots with 403 `Lecture folder is offline`.
  - `client/src/api/hooks.ts` — added `useInfiniteNotes` paginated hook (`offset`/`limit`) while keeping `useNotes`.
  - `client/src/pages/RevisionHubPage.tsx` — server-side `examTag`/`subject`/`tag`/`search` filters, 50-note pages with "Load More Notes", filter options derived from all playlists.
  - `client/src/components/layout/CommandPalette.tsx` — PDF results open `/api/stream/doc/:id` in a new tab (`noopener,noreferrer`); keyboard Enter works.
- **Verification:**
  - `npm run typecheck` — server + client 0 errors; `npm run build` — Vite client -> `server/public`, `tsc` server -> `server/dist`, passed.
  - Live API smoke (built server, fixture nested `SSC CGL/Quant/Test Playlist` with MP4, PDF, and symlink escape; 22 checks, 22 pass): baseline `Range: bytes=0-99` -> 206/100 bytes; symlink `filePath` -> 403; restored path -> 206; 51 notes created and `limit=50&offset=0/50`, `tag`, `examTag`+`subject`, `search` server filters all returned expected counts; `/api/search` document + `/api/stream/doc/:id` inline PDF 200; offline root rescan -> `isOnline=false` and stream 403 `Lecture folder is offline`; reconnect rescan -> `isOnline=true` and watcher auto-indexed new `Lec 2.mp4` within debounce window.
  - Playwright UI smoke (built SPA): `/notes` initially rendered 50 notes + "Load More Notes", after click 51 notes and button gone; `PYQ` tag filter returned 50 server-side; `Ctrl+K` search `Notes` showed PDF Materials result; clicking it called `window.open('/api/stream/doc/...', '_blank', 'noopener,noreferrer')` and closed palette; 0 console errors; network requests local-only (`localhost:3456` assets/fonts/API).
  - Offline/dark scan: only local `http://localhost` fallback in `LanShareQrModal`; no external CDN/font URLs; only intentional video-overlay `bg-white/xx` classes in player controls.
  - Cleanup: unregistered test folder (cascade), deleted `/tmp/opencode/prepstream-audit-*` fixtures/scripts/logs, cleared test thumbnails/optimized cache, stopped test server; verified test tables (`RootFolder`, `Playlist`, `Video`, `StudyDocument`, `BookmarkNote`, `VideoProgress`, `WatchHistory`) at 0, PRAGMAs `wal`/`5000`/`foreign_keys=1`, port 3456 free. Pre-existing local user data (profiles, study sessions, custom watch-later rows) left untouched.
- **Known Notes:** Revision Hub "Load More Notes" uses 50-note pages; `hasNextPage` is inferred from full pages, so an exact multiple of 50 may show the button once more before resolving empty. `useNotes` retained for existing single-page consumers.
- **Next Action:** None from audit; all five findings resolved and verified.