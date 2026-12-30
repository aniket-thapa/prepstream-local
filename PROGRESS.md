# PrepStream Local — Build Progress & Session Ledger

## Current Status
- **Active Phase:** Phase 1 Complete — ready for Phase 2
- **Last Completed Task:** Phase 1 foundation, Prisma SQLite schema + seed, `/api/health`, `/api/fs/browse`, `/api/folders` CRUD, dark App Shell, Settings folder browser flow
- **Build Health:** `npm run typecheck` clean (server + client); `npm run build` clean; live HTTP smoke tests passed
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
- [ ] `hashService.ts` (size + first 64KB + last 64KB partial SHA-256)
- [ ] `naturalSort.ts` + `pathSafety.ts`
- [ ] `mediaService.ts` (`ffprobe` metadata, codec compatibility check, bounded concurrency=2 `ffmpeg` thumbnail queue)
- [ ] `syncService.ts` (recursive scan, rename/move hash recovery, PDF discovery, offline drive safety)
- [ ] `watcherService.ts` (`chokidar` v4 + `awaitWriteFinish` + debounced re-sort)
- [ ] `GET /api/folders/sync-status`, `/api/playlists`, `/api/playlists/:id` + Courses Page UI
- [ ] Phase 2 verification passed (rename-preserves-ID test + natural sort test)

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