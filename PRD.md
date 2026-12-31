# Product Requirements Document (PRD): PrepStream Local (Offline YouTube-Style LMS)

## 1. Product Overview & Non-Negotiable Principles

**PrepStream Local** is a 100% offline, self-hosted, YouTube-style Learning Management System (LMS) designed for studying downloaded video lectures, courses, and PDF materials for Indian government examinations (UPSC, SSC, GATE, Banking/IBPS, Railways/RRB, State PCS, and Defence).

### Non-Negotiable Engineering Constraints

1. **100% Offline Operation:** Zero external API calls, zero cloud logins, zero external CDNs, and zero Google Fonts links. All fonts, icons, thumbnails, database files, and dependencies MUST be bundled locally.
2. **Dark Mode Only:** No light mode, no theme switcher. The entire UI uses a single, high-contrast, eye-strain-free dark palette engineered for 6–10 hour study sessions.
3. **One-Click Execution:** In production mode, a single Node.js process serves both the compiled React frontend and backend APIs on a single port (`3456`) and automatically launches the user's default browser.
4. **Zero Destructive Disk Operations:** The application NEVER deletes, renames, or modifies the user's original lecture files (except when the user explicitly clicks "Optimize/Remux Copy" which writes a new `.mp4` or replaces only upon confirmation).
5. **History Preservation Guarantee:** Renaming or moving a video file between folders MUST NOT erase its resume timestamp, completion status, or notes. Disconnecting an external drive MUST NOT delete database records.

---

## 2. Exact Tech Stack & Runtime Dependencies

All packages must be pinned to stable releases and written in strict **TypeScript** across both frontend and backend.

| Layer | Technology | Exact Role & Implementation Rules |
| --- | --- | --- |
| **Runtime** | Node.js 22 LTS | Single runtime for backend, file watcher, and static frontend host. |
| **Package Manager** | `npm` (Workspaces) | Monorepo with `/client` and `/server` workspaces. |
| **Frontend Framework** | React 19 + Vite 6 + TypeScript | Fast SPA with client-side routing (`react-router-dom` v7). |
| **Styling** | Tailwind CSS v4 | Utility-first styling using strictly defined dark-mode CSS tokens. |
| **Offline Assets** | `@fontsource/inter`, `@fontsource/jetbrains-mono`, `lucide-react` | Locally bundled UI font, monospace timestamp font, and crisp stroke icons. |
| **State & Data Fetching** | `@tanstack/react-query` v5 + `zustand` | TanStack Query for server state/caching; Zustand strictly for active video player & UI state. |
| **Backend Server** | Express 5 + TypeScript (`tsx` for dev, `tsc` for build) | REST API, HTTP 206 byte-range video streamer, PDF inline server, SPA static host. |
| **Database & ORM** | SQLite + Prisma ORM | Local file at `./data/prepstream.db`. MUST run `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;` on startup. |
| **Folder Sync** | `chokidar` v4 | Real-time filesystem watcher. Do NOT use glob patterns (removed in v4); filter by file extension in callback. |
| **Media Processing** | System `ffmpeg` + `ffprobe` via native `node:child_process` (`execFile` / `spawn`) | Metadata extraction, JPEG thumbnail generation, and codec compatibility fallback. Do NOT use unmaintained `fluent-ffmpeg`. |
| **QR Code Generation** | `qrcode` (npm) | Generates local Wi-Fi URL QR code offline for instant phone/tablet LAN streaming. |
| **Validation** | `zod` | Runtime validation for all API request bodies, query params, and JSON import files. |

---

## 3. Monorepo Directory Structure

The AI agent MUST follow this exact directory layout:

```text
prepstream-local/
├── package.json                  # Root workspace scripts (dev, build, start, setup)
├── docker-compose.yml            # Portable sharing setup
├── Dockerfile                    # Multi-stage Node 22 + ffmpeg container
├── launch.sh                     # Linux one-click launcher (starts server + opens browser)
├── launch.bat                    # Windows one-click launcher
├── launch.command                # macOS one-click launcher
├── install-desktop-shortcut.sh   # Creates Linux .desktop app icon
├── data/                         # Git-ignored runtime folder (auto-created on boot)
│   ├── prepstream.db             # SQLite database
│   └── cache/
│       └── thumbnails/           # Generated .jpg video thumbnails (<videoId>.jpg)
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   ├── prisma/
│   │   └── schema.prisma         # Complete SQLite schema
│   └── src/
│       ├── index.ts              # Server bootstrap, WAL init, SPA static mount, LAN IP log
│       ├── config/
│       │   └── env.ts            # Port (3456), DATA_DIR, THUMB_DIR, supported extensions
│       ├── db/
│       │   └── prisma.ts         # Singleton PrismaClient + WAL/BusyTimeout PRAGMAs
│       ├── services/
│       │   ├── hashService.ts    # Fast partial file hashing (size + first 64KB + last 64KB)
│       │   ├── mediaService.ts   # ffprobe metadata, codec check, ffmpeg thumbnail queue & remux
│       │   ├── syncService.ts    # Recursive scan, natural sort, rename/move recovery, offline flag
│       │   ├── watcherService.ts # chokidar v4 real-time watcher with awaitWriteFinish
│       │   └── networkService.ts # Auto-detect LAN IPv4 address + QR data URL
│       ├── routes/
│       │   ├── fsRoutes.ts       # Server-side local directory browser
│       │   ├── folderRoutes.ts   # Register/remove/rescan root folders
│       │   ├── playlistRoutes.ts # Folder playlists + Custom virtual playlists
│       │   ├── videoRoutes.ts    # Video metadata, search, optimize/remux trigger
│       │   ├── streamRoutes.ts   # HTTP 206 byte-range streaming + live transcode fallback + PDF serve
│       │   ├── progressRoutes.ts # Throttled progress saves, sendBeacon endpoint, completion toggle
│       │   ├── historyRoutes.ts  # Chronological watch history + Continue Watching
│       │   ├── noteRoutes.ts     # Timestamped bookmarks & notes CRUD + search
│       │   ├── analyticsRoutes.ts# Streaks, daily study log, subject breakdown
│       │   ├── profileRoutes.ts  # Local profiles + AppState + JSON Export/Import
│       │   └── searchRoutes.ts   # Global Ctrl+K unified search
│       └── utils/
│           ├── naturalSort.ts    # Intl.Collator numeric sorting (Lecture 2 before Lecture 10)
│           └── pathSafety.ts     # Strict path traversal verification against registered roots
└── client/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts            # Dev proxy /api -> localhost:3456; build output -> ../server/public
    ├── index.html                # Dark background set inline to prevent white flash on load
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── styles/
        │   └── index.css         # Tailwind v4 + exact dark-mode CSS variables + custom scrollbars
        ├── api/                  # Typed Axios/Fetch client + React Query hooks
        ├── store/                # Zustand stores (playerStore, uiStore, profileStore)
        ├── components/
        │   ├── layout/           # TopBar, CollapsibleSidebar, MainShell, CommandPalette (Ctrl+K)
        │   ├── player/           # CustomVideoPlayer, SpeedMenu (0.25x-4x), ABLoopBar, ShortcutsModal
        │   ├── playlist/         # PlaylistCard, VideoRow, RemainingTimeBadge, AddToCustomPlaylistModal
        │   ├── notes/            # TimestampNoteDrawer, QuickNotePopover, PdfSplitPanel
        │   ├── folders/          # ServerFolderBrowserModal, SyncStatusBadge
        │   └── share/            # LanShareQrModal, ProfileSwitcherModal
        └── pages/
            ├── HomePage.tsx      # Continue Watching Hero + Recent Playlists + Daily Goal Strip
            ├── WatchPage.tsx     # YouTube-style Watch Layout + Playlist Queue + Notes/PDF Tabs
            ├── CoursesPage.tsx   # Filterable Grid by Exam / Subject / Teacher + Custom Playlists
            ├── HistoryPage.tsx   # Grouped Chronological History (Today, Yesterday, Earlier)
            ├── RevisionHubPage.tsx # All Bookmarked Notes & Tricks filterable by Tag/Subject
            ├── AnalyticsPage.tsx # Study Streak, 90-Day Heatmap, Subject Hours Bar Chart
            └── SettingsPage.tsx  # Root Folders, Manual Rescan, LAN Share QR, Export/Import JSON

```

---

## 4. Design System & UX Specification (Dark Mode Only)

The interface must feel sleek, ultra-clean, uncluttered, and immediately familiar to YouTube users—without YouTube's algorithmic distractions, ads, or visual noise.

### Exact Color Palette (Mandatory CSS Variables)

Define these tokens in `client/src/styles/index.css` and set `background-color: #0B0D10` directly on `<html>` and `<body>` in `index.html` to guarantee zero white flash on page reload.

| Token | Hex | Usage |
| --- | --- | --- |
| `--bg-base` | `#0B0D10` | Main application canvas and page background |
| `--bg-surface` | `#13161C` | Cards, sidebar, playlist panels, drawers |
| `--bg-elevated` | `#1B2029` | Modals, dropdown menus, hover states, Command Palette |
| `--bg-hover` | `#242B37` | Interactive row hover, active buttons |
| `--border-subtle` | `#252B36` | Hairline `1px` dividers and card borders |
| `--text-primary` | `#F3F4F6` | Video titles, primary headings, active labels |
| `--text-secondary` | `#9CA3AF` | Teacher names, durations, metadata, timestamps |
| `--text-muted` | `#6B7280` | Disabled controls, empty-state hints |
| `--accent-primary` | `#3B82F6` | Primary CTAs, active tabs, focus rings, scrubber fill |
| `--accent-hover` | `#60A5FA` | Primary button hover |
| `--status-complete` | `#10B981` | Completed lecture checkmarks, streak active days |
| `--status-warning` | `#F59E0B` | Unoptimized codec badge, disconnected drive indicator |
| `--status-danger` | `#EF4444` | Watch progress red-accent bar on thumbnails (optional subtle indicator), delete actions |
| `--tag-formula` | `#8B5CF6` | Bookmark tag: Formula / Concept |
| `--tag-doubt` | `#F97316` | Bookmark tag: Doubt |
| `--tag-pyq` | `#06B6D4` | Bookmark tag: PYQ / Exam Important |

### Typography & Spacing Rules

* **UI Font:** `Inter`, system-ui, sans-serif.
* **Timestamps & Numbers:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` so time counters (`15:30 / 1:12:45`), playback speeds (`2.5x`), and remaining hours never jitter horizontally while updating.
* **Border Radius:** `12px` (`rounded-xl`) for video thumbnails, player frame, and cards; `8px` (`rounded-lg`) for buttons and inputs; `9999px` (`rounded-full`) for filter chips and exam pills.
* **Density & Cleanliness:** Generous `16px–24px` section spacing; maximum 2 lines (`line-clamp-2`) for video titles on cards; clean thin custom dark scrollbars (`6px` width, `#252B36` thumb).

### Layout Geometry

* **Top Navigation Bar (`56px` fixed height):**
* Left: Sidebar collapse toggle + App Logo (`PrepStream`).
* Center: Clickable Search trigger (`Search lectures, notes, teachers...  Ctrl+K`).
* Right: Sync indicator pill (spinning dot while scanning, green idle dot), LAN Share icon button, Active Profile avatar button.


* **Left Collapsible Sidebar (`220px` expanded / `68px` mini-rail / hidden drawer on mobile):**
* Navigation links: `Home`, `Courses & Playlists`, `History`, `Revision Notes`, `Analytics`, `Settings`.
* Divider + `Pinned Playlists` quick-access list (top 5 recently opened playlists).


* **Watch Page Layout (Desktop):**
* **Default Mode:** 2-column CSS Grid (`minmax(0, 1fr) 400px`, `20px` gap). Left column holds the 16:9 Video Player, Action Bar (Title, Teacher/Subject pills, Speed indicator, Mark Complete toggle, Add to Playlist, Optimize Codec if needed), and tabbed bottom area (`Notes & Bookmarks` | `PDF Materials` | `Overview`). Right column holds the sticky **Playlist Queue Panel** showing completion count, dynamic remaining time calculator, search-within-playlist input, and scrollable lecture list auto-scrolled to the active video.
* **Theater Mode (`T` hotkey):** Video player spans full viewport width (max height `78vh`) above the 2-column bottom grid (Notes/PDF on left, Playlist Queue on right).
* **Side-by-Side PDF Mode:** Toggle button on the Watch Page opens an attached lecture PDF in the right column (replacing the playlist queue temporarily) so the student can read class slides/PYQs while watching the lecture simultaneously.



---

## 5. Complete SQLite Database Schema (`server/prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = "file:../../data/prepstream.db"
}

model Profile {
  id            String          @id @default(cuid())
  name          String          @unique
  avatarColor   String          @default("#3B82F6")
  dailyGoalMins Int             @default(180)
  createdAt     DateTime        @default(now())

  appState        AppState?
  progress        VideoProgress[]
  watchHistory    WatchHistory[]
  notes           BookmarkNote[]
  customPlaylists CustomPlaylist[]
  studySessions   StudySession[]
}

model RootFolder {
  id             String     @id @default(cuid())
  name           String
  absPath        String     @unique
  defaultExam    String?    // e.g., "SSC CGL", "UPSC", "GATE CS", "IBPS", "RRB"
  defaultSubject String?
  isOnline       Boolean    @default(true)
  lastScannedAt  DateTime?
  createdAt      DateTime   @default(now())

  playlists      Playlist[]
}

model Playlist {
  id                String          @id @default(cuid())
  rootFolderId      String
  rootFolder        RootFolder      @relation(fields: [rootFolderId], references: [id], onDelete: Cascade)
  title             String
  folderPath        String          @unique
  examTag           String          @default("General")
  subject           String          @default("Uncategorized")
  teacher           String          @default("Unknown")
  preferredSpeed    Float           @default(1.0)
  isPinned          Boolean         @default(false)
  isOnline          Boolean         @default(true)
  lastOpenedAt      DateTime?
  createdAt         DateTime        @default(now())
  updatedAt         DateTime        @updatedAt

  videos            Video[]
  documents         StudyDocument[]
  watchHistory      WatchHistory[]

  @@index([examTag])
  @@index([subject])
  @@index([lastOpenedAt])
}

model Video {
  id                  String   @id @default(cuid())
  playlistId          String
  playlist            Playlist @relation(fields: [playlistId], references: [id], onDelete: Cascade)
  title               String
  fileName            String
  filePath            String   @unique
  fileHash            String   // Fast partial SHA-256 (size + first 64KB + last 64KB)
  fileSizeBytes       BigInt
  durationSec         Float    @default(0)
  width               Int?
  height              Int?
  videoCodec          String?  // e.g., "h264", "hevc", "vp9"
  audioCodec          String?  // e.g., "aac", "ac3", "opus"
  containerFormat     String?  // e.g., "mp4", "mkv", "webm"
  isBrowserCompatible Boolean  @default(true)
  thumbnailPath       String?  // Relative path inside data/cache/thumbnails
  sortOrder           Int      @default(0)
  isMissing           Boolean  @default(false) // Soft flag if drive unplugged or file removed
  createdAt           DateTime @default(now())
  updatedAt           DateTime @updatedAt

  progress            VideoProgress[]
  watchHistory        WatchHistory[]
  notes               BookmarkNote[]
  customPlaylistItems CustomPlaylistItem[]

  @@index([playlistId, sortOrder])
  @@index([fileHash])
}

model StudyDocument {
  id            String   @id @default(cuid())
  playlistId    String
  playlist      Playlist @relation(fields: [playlistId], references: [id], onDelete: Cascade)
  title         String
  fileName      String
  filePath      String   @unique
  fileSizeBytes BigInt
  fileType      String   // "pdf" | "image" | "txt"
  isMissing     Boolean  @default(false)
  createdAt     DateTime @default(now())

  @@index([playlistId])
}

model VideoProgress {
  id              String    @id @default(cuid())
  profileId       String
  profile         Profile   @relation(fields: [profileId], references: [id], onDelete: Cascade)
  videoId         String
  video           Video     @relation(fields: [videoId], references: [id], onDelete: Cascade)
  lastPositionSec Float     @default(0)
  maxWatchedSec   Float     @default(0)
  isCompleted     Boolean   @default(false)
  completedAt     DateTime?
  updatedAt       DateTime  @updatedAt

  @@unique([profileId, videoId])
  @@index([profileId, updatedAt])
}

model WatchHistory {
  id              String   @id @default(cuid())
  profileId       String
  profile         Profile  @relation(fields: [profileId], references: [id], onDelete: Cascade)
  videoId         String
  video           Video    @relation(fields: [videoId], references: [id], onDelete: Cascade)
  playlistId      String
  playlist        Playlist @relation(fields: [playlistId], references: [id], onDelete: Cascade)
  positionSec     Float    @default(0)
  watchedDeltaSec Float    @default(0)
  watchedAt       DateTime @default(now())

  @@index([profileId, watchedAt])
}

model BookmarkNote {
  id           String   @id @default(cuid())
  profileId    String
  profile      Profile  @relation(fields: [profileId], references: [id], onDelete: Cascade)
  videoId      String
  video        Video    @relation(fields: [videoId], references: [id], onDelete: Cascade)
  timestampSec Float
  title        String
  content      String   @default("")
  tag          String   @default("REVISION") // "FORMULA" | "DOUBT" | "REVISION" | "PYQ" | "TRICK"
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@index([profileId, videoId, timestampSec])
  @@index([tag])
}

model CustomPlaylist {
  id          String               @id @default(cuid())
  profileId   String
  profile     Profile              @relation(fields: [profileId], references: [id], onDelete: Cascade)
  title       String
  description String               @default("")
  isSystem    Boolean              @default(false) // true for built-in "Watch Later"
  createdAt   DateTime             @default(now())
  updatedAt   DateTime             @updatedAt

  items       CustomPlaylistItem[]

  @@index([profileId])
}

model CustomPlaylistItem {
  id               String         @id @default(cuid())
  customPlaylistId String
  customPlaylist   CustomPlaylist @relation(fields: [customPlaylistId], references: [id], onDelete: Cascade)
  videoId          String
  video            Video          @relation(fields: [videoId], references: [id], onDelete: Cascade)
  sortOrder        Int            @default(0)
  addedAt          DateTime       @default(now())

  @@unique([customPlaylistId, videoId])
  @@index([customPlaylistId, sortOrder])
}

model StudySession {
  id          String   @id @default(cuid())
  profileId   String
  profile     Profile  @relation(fields: [profileId], references: [id], onDelete: Cascade)
  dateStr     String   // "YYYY-MM-DD" in local timezone
  subject     String   @default("Uncategorized")
  watchedSecs Float    @default(0)

  @@unique([profileId, dateStr, subject])
  @@index([profileId, dateStr])
}

model AppState {
  id                   String   @id @default(cuid())
  profileId            String   @unique
  profile              Profile  @relation(fields: [profileId], references: [id], onDelete: Cascade)
  lastOpenedPlaylistId String?
  lastPlayedVideoId    String?
  defaultPlaybackSpeed Float    @default(1.0)
  autoplayNext         Boolean  @default(true)
  theaterMode          Boolean  @default(false)
  updatedAt            DateTime @updatedAt
}

```

**Startup Seed Rule:** On first boot, if `Profile` table is empty, automatically create a default profile named `"Default"` (`avatarColor: "#3B82F6"`), its `AppState` row, and its system `"Watch Later"` (`isSystem: true`) custom playlist.

---

## 6. Detailed Functional Specifications

### Module A: Local Folder Browser & Sync Engine

1. **Server-Side Folder Picker (Solves Browser Path Limitation):**
* Browsers block reading absolute local paths via `<input type="file">`.
* Provide a `ServerFolderBrowserModal` powered by `GET /api/fs/browse?path=...` that lists OS drives/mount points (Windows `C:\`, `D:\`; Linux `/`, `/home/<user>`, `/media`, `/mnt`; macOS `/`, `/Users/<user>`, `/Volumes`) and child subdirectories, plus a manual text input to paste any absolute path.


2. **Supported Extensions:**
* Videos: `.mp4`, `.mkv`, `.webm`, `.mov`, `.m4v`, `.avi`, `.ts`.
* Study Documents: `.pdf`, `.png`, `.jpg`, `.jpeg`, `.txt`.
* Ignore hidden files/folders starting with `.` and system folders (`node_modules`, `$RECYCLE.BIN`, `System Volume Information`).


3. **Folder-to-Playlist Mapping:**
* Every directory inside a registered `RootFolder` that directly contains at least 1 video file becomes a `Playlist`.
* Playlist `title` defaults to the folder's basename (cleaned of underscores), while `subject` auto-infers from the immediate parent folder name if nested (e.g., `SSC_CGL/Quantitative_Aptitude/Percentage_By_Gagan_Sir` maps to `examTag: "SSC CGL"`, `subject: "Quantitative Aptitude"`, `title: "Percentage By Gagan Sir"`). All metadata tags remain user-editable in the UI.
* Clean video `title` by stripping the file extension while preserving original `fileName`.


4. **Natural Alphanumeric Sorting:**
* Sort all videos within a playlist using `new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare(a.fileName, b.fileName)`.
* Guarantees `Lec 1.mp4`, `Lec 2.mp4`, ..., `Lec 10.mp4` appear in exact lecture order, never lexicographical `1, 10, 2`.


5. **Fast Partial File Hash & Rename/Move Preservation:**
* Compute `fileHash = SHA256(fileSizeBytes + first 65536 bytes + last 65536 bytes)` (or full file if smaller than 128 KB). Takes less than 2ms per GB.
* During scan/sync: if a newly seen `filePath` matches an existing `Video` record whose `isMissing = true` (or whose old path no longer exists on disk) and shares the exact `fileHash`, **UPDATE** the existing row's `filePath`, `fileName`, `title`, and `playlistId` instead of creating a new row. All `VideoProgress`, `WatchHistory`, and `BookmarkNote` rows remain intact.


6. **External Drive / Unplugged Disk Safety:**
* Before syncing a `RootFolder`, check `fs.existsSync(rootFolder.absPath)`.
* If missing, set `RootFolder.isOnline = false` and all child `Playlist.isOnline = false`, and **abort deletion/missing-file sweeps** for that root. Render a subtle amber `"Drive Offline"` badge on those playlists until reconnected.


7. **Real-Time Watcher (`chokidar` v4):**
* Watch all online `RootFolder` paths with `{ ignoreInitial: true, persistent: true, awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 500 } }`.
* Filter events in JS by allowed extensions. Debounce playlist re-sorting by 1000ms on batch copies.


8. **Background Thumbnail & Metadata Queue:**
* Run `ffprobe` (`-v quiet -print_format json -show_format -show_streams`) to extract `durationSec`, `width`, `height`, `videoCodec`, `audioCodec`, and `containerFormat`.
* Run a bounded worker queue (**max concurrency = 2**) using `ffmpeg` to extract a `480px`-wide JPEG thumbnail at `Math.min(durationSec * 0.1, 30)` seconds (`-ss <t> -i <file> -vframes 1 -vf scale=480:-1 -q:v 4`). Save to `data/cache/thumbnails/<videoId>.jpg`.
* Never block the UI or API while thumbnails generate; stream SSE or poll sync status (`GET /api/folders/sync-status`) to display progress in the Top Bar.



---

### Module B: Video Streaming & Codec Compatibility Engine

1. **Strict Path Traversal Security:**
* Streaming endpoints NEVER accept raw filesystem paths. They strictly accept `:videoId` or `:docId`, fetch `filePath` from SQLite, and verify `path.resolve(filePath)` resides inside an active `RootFolder.absPath`.


2. **HTTP 206 Byte-Range Streaming (`GET /api/stream/video/:videoId`):**
* Parse the `Range` header (`bytes=start-end`). Default chunk size: `2 MB` if `end` is omitted.
* Return HTTP `206 Partial Content` with exact `Content-Range`, `Accept-Ranges: bytes`, `Content-Length`, and `Content-Type` headers using `fs.createReadStream(filePath, { start, end })`.
* Properly destroy the read stream on `req.on('close')` to prevent file descriptor leaks during rapid scrubbing.


3. **Browser Compatibility Classification:**
* Mark `isBrowserCompatible = true` when:
* Container is `mp4`, `webm`, `m4v`, or `mov`, AND
* `videoCodec` is `h264`, `vp8`, `vp9`, or `av1`, AND
* `audioCodec` is `aac`, `mp3`, `opus`, `vorbis`, or `flac` (or no audio stream).


* Mark `isBrowserCompatible = false` for `.mkv`, `.avi`, `.ts`, `hevc`/`h265` (when unsupported), or `ac3`/`eac3`/`dts` audio.


4. **Automatic Fallback & One-Click Optimization:**
* When playing an incompatible video, the player automatically requests `/api/stream/transcode/:videoId?start=<sec>`.
* Backend spawns `ffmpeg` piping fragmented MP4 (`-movflags frag_keyframe+empty_moov`): copies H.264 video stream (`-c:v copy`) if video is already H.264 (near-zero CPU!) or fast-transcodes (`-c:v libx264 -preset ultrafast -crf 23`), and transcodes audio to AAC (`-c:a aac -b:a 128k`). Kills `ffmpeg` immediately on client disconnect (`req.on('close')`).
* Display a subtle banner below the player on incompatible videos: *"MKV/Unsupported Codec detected — playing via live stream. [Optimize to MP4]"* which triggers a background remux/transcode job (`POST /api/videos/:id/optimize`) saving a browser-native `.mp4` copy for instant byte-range seeking.



---

### Module C: YouTube-Style Custom Video Player (0.25x to 4.0x)

Build a bespoke React overlay around a native HTML5 `<video>` element (do NOT expose default browser video controls).

1. **Speed Engine (High-Speed Lecture Optimization):**
* Presets menu: `0.5x`, `0.75x`, `1x`, `1.25x`, `1.5x`, `1.75x`, `2x`, `2.25x`, `2.5x`, `3x`, `3.5x`, `4x`.
* Custom fine-tuning slider/buttons in `0.1x` increments from `0.25x` up to `4.0x` (hard-capped at `4.0x` because Chromium/Firefox mute audio above `4.0x`).
* Always enforce `video.preservesPitch = true` so fast speech stays clear and non-chipmunk.
* **Per-Playlist Speed Memory:** Changing speed updates `Playlist.preferredSpeed` so slow-speaking teachers automatically stay at `2.25x` while fast-speaking teachers stay at `1.25x`.


2. **YouTube Keyboard Shortcuts (disabled while typing inside `<input>` or `<textarea>`):**
* `Space` or `K`: Play / Pause
* `J` / `L`: Rewind 10s / Forward 10s
* `Left Arrow` / `Right Arrow`: Rewind 5s / Forward 5s
* `Up Arrow` / `Down Arrow`: Volume +5% / -5%
* `M`: Mute / Unmute
* `F`: Toggle Fullscreen
* `T`: Toggle Theater Mode
* `P`: Toggle Picture-in-Picture
* `Shift + .` (Period) / `Shift + ,` (Comma): Increase / Decrease speed by `0.25x`
* `]` / `[`: Fine speed increase / decrease by `0.1x`
* `0` through `9`: Jump to 0%–90% of video duration
* `N`: Pause video and open Quick Timestamp Note input pre-filled with exact current second
* `A` / `B`: Set A-B Loop start point / end point; `Esc` clears loop
* `Shift + N` / `Shift + P`: Next / Previous lecture in playlist
* `?`: Toggle Keyboard Shortcuts cheat-sheet overlay


3. **Player UX Polish:**
* Auto-hide control bar after 2.5 seconds of mouse inactivity while playing; always visible when paused.
* Center ripple feedback icons on Play/Pause, +/-10s seek, Speed change, and Volume change.
* **Timeline Scrubber:** Shows buffered range, current playback bar, and colored vertical tick markers on the timeline wherever the user has saved a `BookmarkNote` (hovering a tick shows the note title; clicking jumps to it).
* **A-B Loop Bar:** Visual highlight segment between timestamps `A` and `B` on the scrubber; automatically seeks back to `A` when `currentTime` reaches `B`.
* **Mobile / Tablet LAN Touch UX:** Double-tap left side (-10s), double-tap right side (+10s), single-tap toggles controls.
* **Auto-Next Overlay:** When a video ends and `autoplayNext` is enabled, show a 5-second circular countdown overlay with the next lecture thumbnail, `"Play Now"`, and `"Cancel"` buttons.



---

### Module D: Bulletproof History & Exact Resume System

1. **Multi-Trigger Progress Saving (`POST /api/progress`):**
* **Throttled Tick:** While playing, send progress update every **5 seconds** (`lastPositionSec`, `watchedDeltaSec`).
* **Immediate Events:** Send immediately on `pause`, `seeked`, and `ended`.
* **Tab Close / Shutdown Protection:** Attach listeners to `visibilitychange` (when `document.visibilityState === 'hidden'`) and `pagehide`/`beforeunload` calling `navigator.sendBeacon('/api/progress/beacon', blob)` (using `text/plain` or `application/json` Blob accepted by Express) so exact seconds like `15:30` are NEVER lost if the laptop closes mid-lecture.


2. **Exact Resume Behavior:**
* Opening any video automatically seeks to `VideoProgress.lastPositionSec` on `loadedmetadata` (unless `isCompleted === true` and `lastPositionSec` is within the last 10 seconds, in which case restart from `0:00`).
* Show a non-intrusive toast for 3 seconds: `"Resumed from 15:30 — [Start Over]"`.


3. **Auto-Completion Rule:**
* Automatically set `isCompleted = true` and `completedAt = now` when `lastPositionSec / durationSec` is greater than or equal to `0.92` (92%) OR remaining time is less than 30 seconds.
* Provide a manual `"Mark as Completed / Unwatched"` toggle button on both the Watch Page and playlist rows.


4. **History & State Management:**
* Every playback session logs/updates an entry in `WatchHistory` (coalesce rapid updates to the same video within a 30-minute window into one history card updated with the latest `watchedAt` and `positionSec`; create a fresh entry if rewatched after 30+ minutes so re-revisions appear chronologically).
* Update `AppState.lastOpenedPlaylistId`, `AppState.lastPlayedVideoId`, and `Playlist.lastOpenedAt` whenever a playlist or video is opened.
* **History Page (`/history`):** Grouped by `Today`, `Yesterday`, `This Week`, `Earlier`. Includes search bar, subject filter, individual item delete, and `"Clear All History"` (with confirmation modal).



---

### Module E: Indian Government Exam LMS Features

1. **Exam, Subject & Teacher Taxonomy:**
* Quick-edit modal on every playlist to assign `examTag` (presets: `UPSC`, `SSC`, `GATE`, `Banking / IBPS`, `Railways / RRB`, `State PCS`, `Defence`, or custom text), `subject` (e.g., `Polity`, `Quant`, `Reasoning`, `Modern History`, `OS`, `DBMS`), and `teacher`.


2. **Dynamic Remaining Time Calculator:**
* Displayed prominently in every Playlist Card and Watch Page Queue Header:
* Progress bar + percentage (`14 / 42 lectures • 33%`).
* Exact remaining unwatched duration calculated as `sum(max(0, durationSec - lastPositionSec))` for incomplete videos.
* Displays live speed-adjusted completion time: e.g., **`18h 20m left at 1x`** | **`9h 10m at 2x`** (plus a live chip matching the playlist's active `preferredSpeed`).




3. **Auto-Paired PDF Notes & PYQs Viewer:**
* Any `.pdf` or image file inside a playlist's folder (or a nested `Notes/` / `PDF/` subfolder) is indexed as a `StudyDocument`.
* Served via `GET /api/stream/doc/:docId` with `Content-Disposition: inline`.
* Rendered inside the Watch Page's `PDF Materials` tab and expandable into the **Side-by-Side Split Panel** next to the video player using native `<iframe src="/api/stream/doc/:docId" />` (with a direct `"Open in New Tab"` button for mobile browsers).


4. **Timestamped Revision Bookmarks & Notes:**
* Pressing `N` (or clicking `+ Add Note at 15:30`) opens a sleek inline editor capturing `timestampSec`, `title`, Markdown `content`, and `tag` (`FORMULA`, `TRICK`, `PYQ`, `DOUBT`, `REVISION`).
* **Revision Hub Page (`/notes`):** Central searchable table/grid of all notes across all courses, filterable by `Exam`, `Subject`, `Tag`, or keyword. Clicking any note navigates directly to `/watch/:videoId?t=<timestampSec>` and starts playback at that exact second.


5. **Custom Virtual Playlists & Watch Later:**
* Users can create unlimited virtual playlists (e.g., *"Weak Topics Before Mains"*, *"Math Formulas Revision"*, *"Watch Later"*) and add lectures from ANY folder without copying video files.
* Supports drag-and-drop (or up/down arrow) reordering of lectures inside custom playlists.


6. **Global Command Palette (`Ctrl + K` / `Cmd + K`):**
* Instant unified search across Video titles, Playlist names, Teachers, Subjects, PDF filenames, and Bookmark Notes content—navigatable entirely via keyboard arrows + `Enter`.


7. **Study Analytics Dashboard (`/analytics`):**
* Top KPI strip: **Today's Study Time** vs Daily Goal progress ring, **Current Day Streak**, **Total Hours Studied**, **Lectures Completed**.
* **90-Day Study Consistency Heatmap** (GitHub-style dark green intensity grid powered by `StudySession`).
* **Subject-Wise Hours Breakdown** (horizontal progress bars showing study time distribution across subjects so weak subjects stand out).
* Note: `StudySession.watchedSecs` counts real wall-clock playback seconds watched (capped at realistic intervals per 5s heartbeat so scrubbing does not inflate study hours).



---

### Module F: LAN Sharing, Profiles & JSON Portability

1. **LAN / Local Wi-Fi Sharing:**
* Express binds strictly to `0.0.0.0` on port `3456` (configurable via `PORT` env var).
* `networkService.ts` inspects `os.networkInterfaces()` to detect the primary non-internal IPv4 address (e.g., `192.168.1.42`).
* **LAN Share Modal:** Displays the clickable LAN URL (`[http://192.168.1.42:3456](http://192.168.1.42:3456)`) + offline-generated SVG/PNG QR Code so the user can scan it with a phone/tablet or share it with a study partner on the same Wi-Fi/hotspot.


2. **Lightweight Local Profile Switcher:**
* Accessible from the Top Bar avatar (no passwords required).
* Create/switch profiles (e.g., `"Aniket"`, `"Friend / Guest"`). Active `profileId` is stored in browser `localStorage` and sent via header `X-Profile-Id` on every API request.
* Ensures friends streaming over Wi-Fi get their own isolated watch history, resume timestamps, notes, and custom playlists without corrupting the owner's progress.


3. **JSON Backup & Study Pack Export/Import:**
* `GET /api/profiles/export`: Downloads a portable `.json` containing the active profile's playlist tags (`examTag`, `subject`, `teacher`), `BookmarkNote` entries (matched by `video.fileHash` + `fileName`), `VideoProgress`, and `CustomPlaylist` definitions.
* `POST /api/profiles/import`: Matches imported records against local videos using `fileHash` (with `fileName` fallback), allowing effortless backups or sharing timestamped revision notes with friends who own the same lecture folders.



---

## 7. Complete REST API Contract

All API routes are prefixed with `/api`. Every stateful endpoint reads `X-Profile-Id` (falling back to the default profile if omitted). Serialize `BigInt` fields (`fileSizeBytes`) as `Number` or `String` in JSON responses to prevent Express JSON serialization crashes.

| Category | Method & Endpoint | Purpose |
| --- | --- | --- |
| **System & FS** | `GET /api/health` | Returns server status, `ffmpeg`/`ffprobe` availability, LAN URL, and active profile. |
|  | `GET /api/fs/browse?path=` | Lists OS roots/drives (if empty) or subdirectories at `path` for folder picker modal. |
| **Folders & Sync** | `GET /api/folders` | Lists all registered `RootFolder` entries with online status and playlist/video counts. |
|  | `POST /api/folders` | Registers a new root folder (`absPath`, `name`, optional `defaultExam`, `defaultSubject`) and triggers background sync. |
|  | `DELETE /api/folders/:id` | Unregisters a root folder from DB (NEVER touches disk files). |
|  | `POST /api/folders/rescan` | Manually rescans all (or specific `folderId`) root folders + checks drive availability. |
|  | `GET /api/folders/sync-status` | Returns `{ isScanning, totalFiles, processedFiles, pendingThumbnails, currentItem }`. |
| **Playlists** | `GET /api/playlists` | Lists folder playlists with filters (`examTag`, `subject`, `teacher`, `search`, `sort`) + computed completion & remaining seconds. |
|  | `GET /api/playlists/:id` | Returns playlist details, naturally sorted `videos` (with active profile's `progress` & note count), and paired `documents`. |
|  | `PATCH /api/playlists/:id` | Updates `title`, `examTag`, `subject`, `teacher`, `preferredSpeed`, `isPinned`. |
| **Custom Playlists** | `GET /api/custom-playlists` | Lists user's virtual playlists including `"Watch Later"`. |
|  | `POST /api/custom-playlists` | Creates a new virtual playlist. |
|  | `POST /api/custom-playlists/:id/items` | Adds a `videoId` to a virtual playlist. |
|  | `PATCH /api/custom-playlists/:id/reorder` | Persists reordered array of `videoId`s. |
|  | `DELETE /api/custom-playlists/:id/items/:videoId` | Removes a video from a virtual playlist. |
| **Videos & Stream** | `GET /api/videos/:id` | Returns single video metadata, progress, playlist context, next/prev video IDs, notes, and folder PDFs. |
|  | `POST /api/videos/:id/optimize` | Triggers background `ffmpeg` remux/transcode to browser-native MP4. |
|  | `GET /api/stream/video/:id` | HTTP 206 byte-range video streaming. |
|  | `GET /api/stream/transcode/:id?start=` | Live `ffmpeg` fragmented MP4 fallback stream for incompatible codecs. |
|  | `GET /api/stream/thumb/:id` | Serves cached JPEG thumbnail (or clean SVG placeholder if generating). |
|  | `GET /api/stream/doc/:id` | Serves paired PDF/image inline (`Content-Disposition: inline`). |
| **Progress & History** | `POST /api/progress` | Upserts `VideoProgress`, updates `WatchHistory`, `StudySession`, and `AppState`. |
|  | `POST /api/progress/beacon` | `navigator.sendBeacon` compatible endpoint for tab-close/shutdown saves. |
|  | `PATCH /api/progress/:videoId/complete` | Explicitly toggles `isCompleted` (`true`/`false`). |
|  | `GET /api/history` | Paginated chronological watch history (`limit`, `cursor`, `search`, `subject`). |
|  | `DELETE /api/history/:id` | Deletes one history entry (`DELETE /api/history` clears all for profile). |
|  | `GET /api/home` | Single optimized payload for Home Page: `continueWatching` (last video + playlist), `recentPlaylists`, `todayStats`, `pinnedPlaylists`. |
| **Notes** | `GET /api/notes` | Lists notes filterable by `videoId`, `playlistId`, `subject`, `tag`, `search`. |
|  | `POST /api/notes` | Creates a timestamped note (`videoId`, `timestampSec`, `title`, `content`, `tag`). |
|  | `PATCH /api/notes/:id` | Edits note title, content, or tag. |
|  | `DELETE /api/notes/:id` | Deletes a note. |
| **Analytics & Search** | `GET /api/analytics` | Returns streak count, 90-day heatmap array, subject hours breakdown, total completed videos. |
|  | `GET /api/search?q=` | Unified `Ctrl+K` search returning grouped top matches: `videos`, `playlists`, `notes`, `documents`. |
| **Profiles & Portability** | `GET /api/profiles` | Lists all local profiles. |
|  | `POST /api/profiles` | Creates a new local profile. |
|  | `PATCH /api/profiles/:id` | Updates name, avatarColor, dailyGoalMins, or `AppState` preferences. |
|  | `GET /api/profiles/export` | Downloads JSON backup of profile's progress, notes, tags, and custom playlists. |
|  | `POST /api/profiles/import` | Imports JSON backup matched by `fileHash` / `fileName`. |

---

## 8. One-Click Launch & Packaging Specification

The user MUST be able to launch the entire system effortlessly without manually starting two servers or opening terminals.

### Production Single-Server Flow

1. Running `npm run build` at the root builds `client/` directly into `server/public/`, compiles `server/src/` into `server/dist/`, and ensures `prisma generate` + `prisma db push` have run.
2. Running `npm start` executes `node server/dist/index.js`:
* Serves all `/api/*` routes.
* Serves static files from `server/public/` with SPA fallback (`*` returns `index.html`).
* Checks if port `3456` is already running a PrepStream instance; if yes, simply opens the browser instead of crashing with `EADDRINUSE`.
* Automatically opens `http://localhost:3456` in the system's default browser (using `xdg-open` on Linux, `start` on Windows, `open` on macOS) unless `NO_BROWSER=1` is set (for Docker).



### One-Click Launcher Scripts

* **`launch.sh` (Linux):** Checks Node/ffmpeg, runs first-time setup if `server/dist` is missing, starts the server in background/terminal, waits for `GET /api/health` HTTP 200, and opens `http://localhost:3456`.
* **`install-desktop-shortcut.sh` (Linux):** Writes `~/.local/share/applications/prepstream-local.desktop` pointing to `launch.sh` so the user can launch PrepStream directly from their application menu or dock with a single click.
* **`launch.bat` (Windows) & `launch.command` (macOS):** Equivalent double-click launchers for friends on Windows/Mac.
* **`Dockerfile` + `docker-compose.yml`:** Includes Node 22 + `ffmpeg`, exposes port `3456`, mounts `./data:/app/data` and user-configurable lecture volumes (e.g., `/path/to/lectures:/lectures:ro`) so anyone can spin it up with `docker compose up -d`.

---

## 9. Edge Cases & Pitfalls the AI Agent MUST Guard Against

1. **Prisma `BigInt` JSON Crash:** `JSON.stringify` throws on `BigInt` (`fileSizeBytes`). Add a dedicated serializer utility or convert `fileSizeBytes` to `Number` in API DTOs before calling `res.json()`.
2. **SQLite Concurrency Lock (`SQLITE_BUSY`):** On database initialization, execute:
```sql
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
PRAGMA foreign_keys = ON;

```


3. **Unicode & Special Characters in Filenames:** Indian exam lecture files frequently contain Hindi/Devanagari characters, `#`, `%`, `&`, brackets `[]()`, and spaces (e.g., `Class #04 - प्रतिशत (100% Trick).mp4`). Always use `encodeURIComponent` where needed, stream strictly by database `videoId` (never raw filenames in URLs), and pass arguments as arrays to `execFile`/`spawn` (never shell-interpolated strings) to avoid command injection or broken paths.
4. **Corrupted or Zero-Byte Video Files:** If `ffprobe` fails on a corrupt/incomplete download, catch the error gracefully, log it, store `durationSec = 0`, and continue scanning the remaining folder instead of crashing the entire sync job.
5. **Missing `ffmpeg` Binary:** On server boot, check `ffmpeg -version` and `ffprobe -version`. If missing, do NOT crash the server—gracefully degrade (skip thumbnail generation and live transcoding) and display a clear amber setup banner in Settings explaining how to install `ffmpeg` (`sudo apt install ffmpeg`).
6. **Large Playlist Performance:** Playlists with 200+ lectures must remain silky smooth—use React memoization on `VideoRow`, lazy-load thumbnails (`loading="lazy"`), and paginate `/api/history` and `/api/notes`.
7. **Player Cleanup on Route Change:** When navigating away from `/watch/:videoId`, flush final progress immediately, revoke any active timers, and pause/unload the `<video>` element to immediately close open HTTP 206 streams on the backend.

---

## 10. AI Agent Phased Implementation Plan & Acceptance Checklist

Instruct the AI coding agent to build and verify sequentially in **5 strict phases**, running type-checks (`tsc --noEmit`) at the end of every phase before moving to the next:

### Phase 1: Foundation, Database & Folder Browser

* Initialize npm workspaces (`/server`, `/client`), TypeScript configs, Tailwind v4 dark-only tokens, local `@fontsource` fonts, Prisma SQLite schema with WAL mode, default profile seeder, and `/api/fs/browse` + `/api/folders` endpoints.
* **Verify:** Server boots cleanly on `0.0.0.0:3456`, creates `data/prepstream.db`, and browses local directories accurately.

### Phase 2: Folder Sync Engine, Natural Sort & Media Pipeline

* Implement `hashService`, `naturalSort`, `mediaService` (`ffprobe` + bounded `ffmpeg` thumbnail queue), `syncService` (with rename/move hash preservation & offline drive guard), and `chokidar` v4 `watcherService`.
* **Verify:** Adding a folder indexes videos in natural order (`2` before `10`), generates cached thumbnails, discovers PDFs, and preserves `VideoProgress` after renaming a file on disk.

### Phase 3: Byte-Range Streaming & Custom YouTube Video Player

* Build `/api/stream/video/:id` (HTTP 206), `/api/stream/transcode/:id` fallback, `/api/stream/doc/:id`, and the full custom React `<CustomVideoPlayer>` with `0.25x–4.0x` speeds, pitch preservation, all YouTube hotkeys, A-B loop, timeline bookmark markers, theater mode, PiP, and auto-next countdown.
* **Verify:** Instant seeking in multi-GB MP4s, audible pitch-corrected playback at `2x`, `3x`, and `4x`, zero memory/FD leaks on rapid scrubbing.

### Phase 4: History, Resume, LMS Features & UI Pages

* Implement throttled + `sendBeacon` progress tracking, 92% auto-completion, Continue Watching hero, History page, Dynamic Remaining Time calculator, Side-by-Side PDF viewer, Timestamped Notes + Revision Hub, Custom Virtual Playlists, `Ctrl+K` Command Palette, and Analytics Dashboard (streak + 90-day heatmap).
* **Verify:** Closing browser tab mid-video at `15:30` and reopening resumes at `15:30` cleanly; remaining time updates dynamically when switching playback speeds.

### Phase 5: LAN Sharing, Profiles, Portability & One-Click Launchers

* Implement Profile Switcher (`X-Profile-Id`), LAN IP + offline QR code modal, JSON Export/Import, Vite production build piped into `server/public`, single-port auto-browser open, `launch.sh` / `install-desktop-shortcut.sh` / `launch.bat` / `launch.command`, and `Dockerfile` + `docker-compose.yml`.
* **Verify:** Single-click launch opens `http://localhost:3456` with zero console errors, zero external network requests in DevTools Network tab, and streams smoothly to a phone on the same Wi-Fi via the QR code.

---

## 11. Phase 6: Selective Google Drive Integration (Hybrid Local + Cloud Mode)

### 11.1 Core Goals & Guardrails
1. **Selective Folder Sync Only:** Never index the user's entire Google Drive. The user browses their Google Drive (My Drive, Shared with Me, or Search) inside a dedicated modal and registers **only the specific folders** they select.
2. **Automatic & On-Demand Updates:** Selected Drive folders stay updated when new lectures are added, renamed, moved inside the folder, or deleted—via a manual **"Sync Now"** button (global + per-playlist), plus an optional background auto-sync interval (default every 30 minutes while online).
3. **Zero Regression to 100% Offline Local Mode:** Local folders MUST keep working identically when the machine has zero internet connectivity. When offline, Drive playlists remain visible with locally cached thumbnails, progress bars, and searchable notes; attempting to play a Drive video offline shows a clean dark offline state with a Retry button.
4. **Zero Bloat Dependency Rule:** Use Node 22's built-in `fetch` and `node:stream` (`Readable.fromWeb`) for Google OAuth 2.0 and Drive API v3 calls. Do **NOT** install the heavy `googleapis` npm package.
5. **Read-Only Scope & Token Privacy:** Request strictly `https://www.googleapis.com/auth/drive.readonly` + `https://www.googleapis.com/auth/userinfo.email` + `https://www.googleapis.com/auth/userinfo.profile`. NEVER return `accessToken`, `refreshToken`, or `clientSecret` in any API response.

### 11.2 Non-Breaking Prisma Schema Additions (`server/prisma/schema.prisma`)
Add these models and nullable/defaulted columns so all existing local data migrates cleanly via `prisma db push`:

```prisma
model GoogleOAuthConfig {
  id           String   @id @default("singleton")
  clientId     String
  clientSecret String
  updatedAt    DateTime @updatedAt
}

model GoogleDriveAccount {
  id           String       @id @default(cuid())
  email        String       @unique
  displayName  String       @default("")
  accessToken  String
  refreshToken String
  tokenExpiry  DateTime
  isConnected  Boolean      @default(true)
  createdAt    DateTime     @default(now())
  updatedAt    DateTime     @updatedAt

  rootFolders  RootFolder[]
}

```

Extend existing models with these exact fields (keep all existing fields unchanged):

* **`RootFolder`**:
* `sourceType String @default("LOCAL")` (`"LOCAL"` | `"GDRIVE"`)
* `driveAccountId String?` (`driveAccount GoogleDriveAccount? @relation(fields: [driveAccountId], references: [id], onDelete: Cascade)`)
* `driveFolderId String?`
* `autoSyncIntervalMins Int @default(30)` (0 = manual only)
* *Convention:* For `GDRIVE` roots, set `absPath` to deterministic virtual URI `gdrive://<driveAccountId>/<driveFolderId>` so existing `@unique` constraints remain valid.


* **`Playlist`**:
* `sourceType String @default("LOCAL")`
* `driveFolderId String?`
* *Convention:* For `GDRIVE` playlists, set `folderPath` to `gdrive://<driveAccountId>/<driveFolderId>`.


* **`Video`**:
* `sourceType String @default("LOCAL")`
* `driveAccountId String?`
* `driveFileId String? @unique`
* `mimeType String?`
* *Convention:* For `GDRIVE` videos, set `filePath` to `gdrive://<driveAccountId>/<driveFileId>` and `fileHash` to `md5Checksum ?? "gdrive:" + driveFileId + ":" + size`.


* **`StudyDocument`**:
* `sourceType String @default("LOCAL")`
* `driveAccountId String?`
* `driveFileId String? @unique`
* `mimeType String?`
* *Convention:* For `GDRIVE` documents, set `filePath` to `gdrive://<driveAccountId>/<driveFileId>`.



### 11.3 OAuth 2.0 & Token Refresh Specification (`server/src/services/gdriveAuthService.ts`)

1. **Credentials Resolution:** Load `clientId` and `clientSecret` from `GoogleOAuthConfig` in SQLite, falling back to `process.env.GOOGLE_CLIENT_ID` and `process.env.GOOGLE_CLIENT_SECRET`.
2. **Redirect URI:** `http://localhost:${PORT}/api/gdrive/callback` (default `http://localhost:3456/api/gdrive/callback`).
3. **OAuth URL Generation:** Include `access_type=offline`, `include_granted_scopes=true`, `response_type=code`, and `prompt=select_account` (use `prompt=consent` ONLY when no `refreshToken` is stored for that account, to avoid burning Google's refresh-token limit). Include a short-lived CSRF `state` token stored in memory.
4. **Token Refresh Mutex:** Maintain an in-memory `Map<string, Promise<string>>` keyed by `accountId`. When `tokenExpiry` is within 5 minutes of `Date.now()`, coalesce all concurrent streaming/API requests onto the single in-flight refresh promise, persist the new `accessToken` + `tokenExpiry` (and updated `refreshToken` if Google returns one) to SQLite, and return the token.
5. **Revocation Handling:** If Google returns `invalid_grant`, mark `GoogleDriveAccount.isConnected = false` and surface a clear `"Reconnect Google Drive"` banner in Settings without deleting any indexed playlists, progress, or notes.

### 11.4 Selective Folder Browser & Scoped Diff Sync (`server/src/services/gdriveSyncService.ts`)

1. **Drive Folder Browser (`GET /api/gdrive/accounts/:accountId/browse`):**
* Supports `mode=mydrive` (default, `parentId=root`), `mode=shared` (`sharedWithMe = true`), and `search=<query>`.
* Queries Drive API v3 `files.list` restricted strictly to `mimeType = 'application/vnd.google-apps.folder' and trashed = false` with `supportsAllDrives=true&includeItemsFromAllDrives=true`.
* Annotates each returned folder with `alreadyAdded: boolean` if its ID is already in `RootFolder`.


2. **Scoped Recursive Diff Sync (Selected Folders Only):**
* Walks ONLY the subtree starting at a registered `RootFolder.driveFolderId` using paginated `files.list` (`pageSize=1000`, `fields=nextPageToken,files(id,name,mimeType,size,md5Checksum,videoMediaMetadata(durationMillis,width,height),thumbnailLink,parents)`).
* **Playlist Mapping:** Any folder in the selected subtree containing at least 1 supported video becomes a `Playlist`. Auto-infer `subject` from parent folder name exactly like local sync; preserve any user-edited `examTag`, `subject`, `teacher`, `preferredSpeed`, or `isPinned` on re-sync.
* **Identity & Update Rules (History Never Lost):**
* Match existing videos strictly by `driveFileId` first.
* **New video added on Drive:** Insert `Video`, apply natural alphanumeric `sortOrder` (`Intl.Collator`), and enqueue local thumbnail download.
* **Video renamed or moved inside selected folder:** Update `title`, `fileName`, `playlistId`, `fileSizeBytes`, and `sortOrder` on the existing row—preserving `Video.id`, `VideoProgress`, `WatchHistory`, `BookmarkNote`, and `CustomPlaylistItem`.
* **Video removed/trashed on Drive:** Set `isMissing = true` (NEVER hard-delete progress/notes). If it reappears later, restore `isMissing = false`.
* **Duration Backfill:** Read `durationSec` from `videoMediaMetadata.durationMillis / 1000`. If Drive hasn't processed metadata yet (`durationSec === 0`), allow the player to backfill exact duration via `PATCH /api/videos/:id/duration` on `loadedmetadata`.


* **Codec Classification:** Mark `isBrowserCompatible = true` for `.mp4`, `.m4v`, `.webm`, `.mov` (or `video/mp4`, `video/webm`); mark `false` for `.mkv`, `.avi`, `.ts`, `video/x-matroska`.
* **Offline Thumbnail Caching:** Download each new video's `thumbnailLink` using `Authorization: Bearer <token>` (requesting `=s480` size where applicable) into `data/cache/thumbnails/<videoId>.jpg` via a bounded concurrency=3 queue. Skip re-downloading if the cached file already exists.
* **Auto-Sync Scheduler:** Run a lightweight timer on server boot checking `GDRIVE` root folders whose `lastScannedAt` is older than `autoSyncIntervalMins` (when `> 0`). Silently skip when offline or when a sync is already running.


3. **Isolation From Local Watchers:**
* `watcherService.ts` (`chokidar`) MUST strictly query `RootFolder` where `sourceType = 'LOCAL'`.
* `syncService.ts` local scans MUST strictly run on `sourceType = 'LOCAL'`; `POST /api/folders/rescan` dispatches `LOCAL` roots to `syncService` and `GDRIVE` roots to `gdriveSyncService`.



### 11.5 Byte-Range Streaming, Live Transcode & PDF Proxy

1. **HTTP 206 Proxy (`GET /api/stream/video/:id` when `sourceType === 'GDRIVE'`):**
* Fetch fresh Bearer token via `gdriveAuthService`.
* Parse client `Range` header. If open-ended (`bytes=start-`) and `fileSizeBytes > 0`, clamp `end = Math.min(start + 4 * 1024 * 1024 - 1, fileSizeBytes - 1)` (4 MB chunks for fast seeking without wasted egress).
* Issue `fetch("https://www.googleapis.com/drive/v3/files/${driveFileId}?alt=media&supportsAllDrives=true", { headers: { Authorization, Range }, signal: abortController.signal })`.
* Attach `req.on('close', () => abortController.abort())` to cancel upstream downloads immediately on scrub/close.
* Retry once on HTTP `401` (forced token refresh) and up to 3 times with exponential backoff (`500ms`, `1500ms`, `3500ms`) on `429` / `500` / `503`.
* Forward `206` (or `200`), `Content-Range`, `Content-Length`, `Accept-Ranges: bytes`, and `Content-Type` headers, and pipe `Readable.fromWeb(upstream.body)` safely to `res`.


2. **MKV / Incompatible Cloud Video Fallback (`GET /api/stream/transcode/:id?start=`):**
* Spawn `ffmpeg` with array args: `['-headers', `Authorization: Bearer ${token}\r\n`, '-ss', String(start), '-i', `https://www.googleapis.com/drive/v3/files/${driveFileId}?alt=media&supportsAllDrives=true`, ...]` piping fragmented MP4 (`-movflags frag_keyframe+empty_moov`) with `req.on('close', () => child.kill('SIGKILL'))`.


3. **Cloud PDF / Document Proxy (`GET /api/stream/doc/:id`):**
* Proxy Drive `?alt=media` with `Content-Disposition: inline`, proper `Content-Type`, and `AbortController` cleanup so Drive PDFs open natively inside the Side-by-Side PDF viewer.


4. **Local Optimize Guard:**
* `POST /api/videos/:id/optimize` returns HTTP `400` with message `"Local MP4 optimization is only available for local disk files"` when `sourceType === 'GDRIVE'`.


5. **Path Safety Guard (`pathSafety.ts`):**
* Run local filesystem containment validation ONLY when `sourceType === 'LOCAL'`.



### 11.6 Phase 6 REST API Additions

| Method & Endpoint | Purpose |
| --- | --- |
| `GET /api/gdrive/config` | Returns `{ configured: boolean, clientIdMasked: string, redirectUri: string }` (never exposes `clientSecret`). |
| `PUT /api/gdrive/config` | Saves `clientId` and `clientSecret` to `GoogleOAuthConfig`. |
| `GET /api/gdrive/auth-url` | Returns `{ url }` for initiating Google OAuth consent. |
| `GET /api/gdrive/callback` | Handles Google OAuth callback, exchanges code, upserts `GoogleDriveAccount`, redirects to Settings UI (`?gdrive=connected`). |
| `GET /api/gdrive/accounts` | Lists connected Drive accounts (email, displayName, isConnected, rootCount — NO tokens). |
| `DELETE /api/gdrive/accounts/:id` | Disconnects account (optionally removes its roots; never touches Google Drive files). |
| `GET /api/gdrive/accounts/:id/browse` | Lists folders inside Drive (`parentId`, `mode=mydrive |
| `POST /api/gdrive/folders` | Registers a selected Drive folder (`accountId`, `driveFolderId`, `name`, `defaultExam`, `defaultSubject`, `autoSyncIntervalMins`) and starts background sync. |
| `POST /api/gdrive/folders/:rootId/sync` | Triggers immediate diff sync for one specific Drive root folder. |
| `POST /api/playlists/:id/sync` | Quick-syncs a single Drive playlist's parent root folder directly from the Watch Page or Playlist Card. |
| `PATCH /api/videos/:id/duration` | Backfills `durationSec` when a freshly uploaded Drive video reports `0` initially. |

### 11.7 Phase 6 Dark UI Additions

1. **Settings Page — Google Drive Section:**
* Collapsible OAuth setup card showing the exact Redirect URI (`http://localhost:3456/api/gdrive/callback` with Copy button), inputs for Client ID & Client Secret, and `"Connect Google Drive"` button.
* Connected accounts list with status dot (`Connected` green / `Reconnect Required` amber) and `"Add Drive Folder"` button.
* Unified Registered Folders table displaying a clear `Local` or `Google Drive` badge, auto-sync interval selector (`Manual`, `15m`, `30m`, `60m`), `"Sync Now"` button, and `"Remove"` button.


2. **`DriveFolderBrowserModal`:**
* Matches `ServerFolderBrowserModal`'s dark styling (`#13161C` / `#1B2029`).
* Tabs: `My Drive` | `Shared with Me`, plus instant folder search input, clickable breadcrumb trail, `"Already Added"` badge on registered folders, optional `Exam` & `Subject` fields, and primary `"Select This Folder"` CTA.


3. **Courses, Watch Page & Player Polish:**
* Add a `Source` filter pill on Courses Page: `All` | `Local` | `Google Drive`.
* Display a subtle `Cloud` icon badge (`lucide-react` `Cloud`) on Drive playlist cards and Watch Page header, plus a 1-click **"Sync Folder"** icon button on Drive playlists to pull newly added lectures immediately.
* In `CustomVideoPlayer`: if streaming a Drive video fails due to network/offline (`503` / `502` / media error when offline), display a clean dark overlay (`"Offline — Connect to the internet to stream this Google Drive lecture"`) with a `"Retry"` button instead of an endless spinner.

---

## 12. Phase 7: Smart Silence Skipping ("Dynamic Speed")

### 12.1 Core Goals & Guardrails
1. **Zero Audio Distortion:** Speaker playback MUST remain clean and unaltered. Audio analysis runs on an isolated Web Audio side-chain branch so filtering background hum never affects what the student hears.
2. **Works on Local & Google Drive Lectures:** Because both local files (`/api/stream/video/:id`) and Google Drive streams are served from the same origin via the Express proxy, Web Audio analysis works identically across both sources with zero CORS issues.
3. **Instant Speech Recovery (Zero Clipped Syllables):** Entering fast-forward requires sustained silence (`minSilenceMs`), while exiting back to normal speed happens **instantly** (0ms delay) on the first detection of speech above the hysteresis recovery threshold.
4. **Never Overwrite Preferred Speed:** Transient speed boosts (`1.75x -> 3.5x -> 1.75x`) MUST NEVER overwrite `Playlist.preferredSpeed` or `AppState.defaultPlaybackSpeed` in SQLite.
5. **Low CPU Footprint:** Detection polls at `50ms` (20 Hz) with a pre-allocated `Float32Array` buffer (zero per-tick allocations). The 60fps live dB meter runs ONLY while the Dynamic Speed popover is open.

### 12.2 Non-Breaking Prisma Schema Additions (`server/prisma/schema.prisma`)
Extend existing models with defaulted/nullable columns so all existing data migrates cleanly via `prisma db push`:

* **`AppState`** (per-profile defaults & lifetime counter):
  * `skipSilenceEnabled Boolean @default(false)`
  * `skipSilenceSpeed Float @default(3.5)` (clamped `1.5` to `4.0`)
  * `skipSilenceThresholdDb Float @default(-35.0)` (clamped `-55.0` to `-15.0`)
  * `skipSilenceMinMs Int @default(450)` (clamped `200` to `1500`)
  * `totalSilenceSavedSecs Float @default(0)`
* **`Playlist`** (optional per-teacher mic calibration):
  * `silenceThresholdDb Float?` (nullable — when `null`, inherits `AppState.skipSilenceThresholdDb`; allows tuning noisy classroom teachers separately from studio-mic teachers)
* **`StudySession`** (daily time-saved tracking):
  * `silenceSavedSecs Float @default(0)`

### 12.3 Web Audio Side-Chain Architecture (`client/src/hooks/useSilenceSkipper.ts`)
1. **Audio Graph Topology:**
   ```text
   MediaElementAudioSourceNode (videoEl)
     ├──> AudioContext.destination                         (clean, unaltered audio output)
     └──> BiquadFilterNode (highpass, 120 Hz, Q=0.707)
            └──> AnalyserNode (fftSize=1024, smoothing=0.1)
                   └──> GainNode (gain=0) ──> destination  (ensures graph pull across all browsers)

```
2. **Lifecycle & StrictMode Safety:**
* Never call `ctx.createMediaElementSource(videoEl)` more than once on the same `<video>` element. Cache the bound audio pipeline in a module-level `WeakMap<HTMLVideoElement, AudioPipeline>`.
* Initialize the `AudioContext` **lazily** the first time `skipSilenceEnabled` is turned on (inside or after a user gesture) so browsers never block playback.
* Call `ctx.resume()` automatically on every `play` event when `ctx.state === 'suspended'`.
* On true unmount of `<CustomVideoPlayer>`, clear the `50ms` interval, reset `video.playbackRate = baseSpeed`, and call `ctx.close()` (deleting the `WeakMap` entry) so repeated Watch Page navigations never exhaust Chromium's `AudioContext` pool.


### 12.4 Hysteresis Detection Engine & Time-Saved Math

Run a `50ms` interval while `skipSilenceEnabled === true`:

1. **Mandatory Bypass Guards (Immediately Hold at `baseSpeed`):**
Skip detection and immediately restore `video.playbackRate = baseSpeed` whenever ANY of the following is true:
* `video.paused || video.ended || video.seeking || video.readyState < 3`
* `video.muted || video.volume === 0` (critical: muting a video zeroes `MediaElementAudioSourceNode` output and must NOT trigger 3.5x skipping)
* `audioCtx.state !== 'running'`


2. **RMS & dBFS Computation:**
* Read `analyser.getFloatTimeDomainData(timeBuffer)` (pre-allocated `Float32Array(1024)`).
* Compute `rms = Math.sqrt(sum(sample * sample) / timeBuffer.length)`.
* Convert to decibels: `db = rms > 1e-7 ? 20 * Math.log10(rms) : -100`.


3. **State Machine (`NORMAL` vs `SKIPPING`):**
* Effective threshold: `thresholdDb = playlist.silenceThresholdDb ?? appState.skipSilenceThresholdDb`.
* Speech recovery threshold: `recoveryDb = thresholdDb + 3.0` (+3 dB hysteresis prevents rapid speed flickering near the noise floor).
* Effective skip speed: `effectiveSkipSpeed = Math.min(4.0, Math.max(skipSilenceSpeed, baseSpeed))` (never slows down below `baseSpeed`, never exceeds Chromium's `4.0x` audible cap).
* **In `NORMAL` state:**
* If `db < thresholdDb`, accumulate `silentMs += deltaMs`.
* Once `silentMs >= skipSilenceMinMs`, transition to `SKIPPING`, set `video.preservesPitch = true`, and set `video.playbackRate = effectiveSkipSpeed`.
* If `db >= thresholdDb`, reset `silentMs = 0`.


* **In `SKIPPING` state:**
* The moment `db >= recoveryDb`, immediately transition to `NORMAL`, reset `silentMs = 0`, and snap `video.playbackRate = baseSpeed`.




4. **Exact Time-Saved Formula:**
* On each `50ms` tick while in `SKIPPING` state (with real elapsed `dtSec` clamped max `0.2s` to ignore tab-sleep spikes):
```ts
if (effectiveSkipSpeed > baseSpeed && baseSpeed > 0) {
  const savedSec = dtSec * ((effectiveSkipSpeed / baseSpeed) - 1);
  sessionSavedSec += savedSec;
  unsentSavedDeltaSec += savedSec;
}

```


* Flush `unsentSavedDeltaSec` inside the existing 5-second `POST /api/progress` and `POST /api/progress/beacon` payloads so `AppState.totalSilenceSavedSecs` and `StudySession.silenceSavedSecs` stay accurate without extra network calls.



### 12.5 Backend API Additions & Updates

* **`PATCH /api/profiles/:id`**: Accept and Zod-validate `skipSilenceEnabled`, `skipSilenceSpeed` (`1.5`–`4.0`), `skipSilenceThresholdDb` (`-55`–`-15`), and `skipSilenceMinMs` (`200`–`1500`) on `AppState`.
* **`PATCH /api/playlists/:id`**: Accept nullable `silenceThresholdDb` (`-55`–`-15` or `null` to reset to global default).
* **`POST /api/progress` & `POST /api/progress/beacon`**: Accept optional `silenceSavedDeltaSec` (clamped `0` to `30` per heartbeat) and atomically increment both `AppState.totalSilenceSavedSecs` and today's `StudySession.silenceSavedSecs`.
* **`GET /api/analytics`**: Include `totalSilenceSavedSecs` and `todaySilenceSavedSecs` in the analytics payload.
* **`GET /api/profiles/export` & `POST /api/profiles/import`**: Include `AppState` silence settings and per-playlist `silenceThresholdDb` in JSON backups.

### 12.6 Dark UI & UX Specification

1. **Player Control Bar — Dynamic Speed Button & Active Indicator:**
* Add a `Zap` icon button (`lucide-react`) right next to the Speed menu in `CustomVideoPlayer`.
* **Off state:** Muted icon (`#9CA3AF`).
* **Armed (Listening) state:** Accent blue (`#3B82F6`) with subtle `"Auto"` dot.
* **Actively Skipping Silence state:** Bright emerald/amber pulse (`#10B981`) showing live boosted speed (e.g., `⚡ 3.5x`) and a tiny non-intrusive badge inside the control bar showing session savings once `>= 10s` (e.g., `Saved 4m 12s`).


2. **Keyboard Shortcut:**
* **`D`**: Toggle Smart Silence Skipping on/off (with center ripple feedback: `"Skip Silence: ON (3.5x)"` / `"Skip Silence: OFF"`).
* Document `D` inside the `?` Keyboard Shortcuts modal.


3. **Dynamic Speed Settings Popover (Anchored Above the `Zap` Button):**
* Dark elevated card (`#1B2029`, `border-[#252B36]`, `rounded-xl`, `w-80`) containing:
* Master Toggle (`Skip Silence`) + Shortcut hint (`D`).
* **Real-Time Audio Level Meter (60fps only while popover is open):** Horizontal dark bar (`-60 dB` to `0 dB`) showing live speech level (blue/green when above threshold, muted gray when below) with a crisp vertical white/amber marker line at the active `thresholdDb` so the student can calibrate visually in 2 seconds.
* **3 One-Click Mic Presets:** `Quiet Mic (-42 dB)` | `Balanced (-35 dB)` | `Noisy Room (-28 dB)`.
* **Fine Sliders (with `font-mono tabular-nums` readouts):**
* Silence Threshold (`-55 dB` to `-15 dB`, step `1 dB`)
* Skip Speed (`1.5x` to `4.0x`, step `0.25x`)
* Trigger Delay (`200 ms` to `1500 ms`, step `50 ms`)


* **Per-Playlist Calibration Checkbox:** `"Save threshold for this playlist only"` (writes `Playlist.silenceThresholdDb` instead of global `AppState`, with a `"Reset to Global"` link when overridden).



4. **Analytics Page KPI Addition:**
* Display a compact **"Time Saved by Skip Silence"** stat card (`font-mono tabular-nums`, e.g., `3h 42m saved`) alongside existing study KPIs.

---

## 13. Phase 8: Course Hierarchy & Topic Subfolder Grouping

### 13.1 Core Goals & Guardrails
1. **No Mixed Subfolders on `/courses`:** By default, `/courses` renders grouped **Course Cards**—never a flat dump of 50+ inner topic subfolders mixed across subjects.
2. **Zero History or Metadata Loss:** Keep `Playlist` as the underlying Topic/Module table so `Video.id`, `VideoProgress`, `WatchHistory`, `BookmarkNote`, `StudyDocument`, and `preferredSpeed` remain 100% intact.
3. **Both Local & Google Drive Parity:** Local folders (`syncService.ts`) and selected Google Drive folders (`gdriveSyncService.ts`) compute identical course grouping keys, relative paths, and natural topic ordering.
4. **Two Registration Modes (`folderMode`):**
   * `SINGLE_COURSE` *(Default)*: Selecting `Arithmetic Maths/` creates **1 Course** (`Arithmetic Maths`) containing all inner subfolders as ordered Topics.
   * `MULTI_COURSE` *(Optional)*: Selecting a parent library like `SSC_CGL/` makes each immediate child folder (`Maths/`, `Polity/`, `Reasoning/`) its own **Course**, keeping their respective subfolders grouped inside each course.

### 13.2 Non-Breaking Prisma Schema Additions (`server/prisma/schema.prisma`)
Add defaulted fields so existing rows migrate cleanly via `prisma db push`:

* **`RootFolder`**:
  * `folderMode String @default("SINGLE_COURSE")` (`"SINGLE_COURSE"` | `"MULTI_COURSE"`)
  * `defaultTeacher String @default("Unknown")`
* **`Playlist`** (acts as a Topic/Section inside a Course):
  * `courseKey String @default("")` (deterministic URL-safe group key, e.g., `root:<rootFolderId>` for `SINGLE_COURSE`, or `root:<rootFolderId>:<slug/hash of top-level child>` for `MULTI_COURSE`)
  * `courseTitle String @default("")` (clean display title of the parent Course)
  * `relativePath String @default("")` (topic path relative to the course root, e.g., `"01 Percentage"` or `"Arithmetic / 01 Percentage"`; `""` if videos sit directly in the course root)
  * `sortOrder Int @default(0)` (natural alphanumeric sort order of topics within the course)
  * Add `@@index([courseKey])` and `@@index([courseKey, sortOrder])`.

### 13.3 Grouping, Nesting & Backfill Rules
1. **Deterministic Course Key Computation (`server/src/utils/courseGrouping.ts`):**
   Create a single shared helper used by both `syncService.ts` and `gdriveSyncService.ts`:
   * Given `rootFolder` (`id`, `name`, `folderMode`) and `relSegments: string[]` (path segments of a video-containing folder relative to the root folder):
     * If `folderMode === "SINGLE_COURSE"`:
       * `courseKey = "c_" + sha256(rootFolder.id).slice(0, 16)`
       * `courseTitle = cleanName(rootFolder.name)`
       * `relativePath = relSegments.join(" / ")`
       * Topic display `title`: if `relSegments.length === 0`, `"Overview / General"`; else `cleanName(relSegments[relSegments.length - 1])`.
     * If `folderMode === "MULTI_COURSE"`:
       * If `relSegments.length === 0`: group under `rootFolder.id` (`courseTitle = cleanName(rootFolder.name)`, `relativePath = ""`).
       * Else: `topFolder = relSegments[0]`, `courseKey = "c_" + sha256(rootFolder.id + "::" + topFolder).slice(0, 16)`, `courseTitle = cleanName(topFolder)`, `relativePath = relSegments.slice(1).join(" / ")`.
2. **Natural Topic Sorting:**
   * After scanning a `RootFolder`, sort all `Playlist` rows within each `courseKey` using `Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })` on `relativePath` (with `""` / root videos pinned first at `sortOrder = 0`).
3. **Startup Idempotent Backfill:**
   * On server boot, if any `Playlist` has `courseKey === ""`, automatically compute and persist `courseKey`, `courseTitle`, `relativePath`, and `sortOrder` from its `RootFolder` + `folderPath` so existing libraries immediately group cleanly without requiring a manual rescan.
4. **Google Drive Traversal Tracking:**
   * During recursive traversal in `gdriveSyncService.ts`, pass `relSegments: string[]` down the folder recursion tree so Drive subfolders receive exact `relativePath`, `courseKey`, `courseTitle`, and natural `sortOrder` values.

### 13.4 Backend API Additions & Updates
| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/courses` | Returns aggregated **Courses** (grouped by `courseKey`), filterable by `examTag`, `subject`, `teacher`, `source` (`ALL` / `LOCAL` / `GDRIVE`), `search`, and `sort`. Each Course object includes: `courseKey`, `title`, `rootFolderId`, `sourceType`, `examTag`, `subject`, `teacher`, `isOnline`, `isPinned`, `topicCount`, `totalVideos`, `completedVideos`, `totalDurationSec`, `remainingDurationSec`, `preferredSpeed`, `coverThumbnailVideoId`, `lastOpenedAt`, `lastVideoId`, and `singlePlaylistId` (non-null when `topicCount === 1`). |
| `GET /api/courses/:courseKey` | Returns full Course header + aggregated progress/remaining time + naturally sorted `topics` (`Playlist[]` with per-topic video counts, completed counts, remaining time, and child `videos` + `documents`). |
| `PATCH /api/courses/:courseKey` | Bulk-updates `courseTitle`, `examTag`, `subject`, `teacher`, `preferredSpeed`, or `isPinned` across all `Playlist` topics belonging to that course in one transaction. |
| `PATCH /api/folders/:id` | Updates a registered `RootFolder`'s `name`, `folderMode` (`SINGLE_COURSE` / `MULTI_COURSE`), `defaultExam`, `defaultSubject`, `defaultTeacher`, or `autoSyncIntervalMins`, immediately recomputing `courseKey`/`relativePath`/`sortOrder` for its playlists. |
| `GET /api/videos/:id` | Extend response with `courseKey`, `courseTitle`, `courseTopics` (lightweight ordered list of topics in the same course), and cross-topic `nextCourseVideoId` / `prevCourseVideoId` so Auto-Next smoothly advances from the end of Topic 1 into Topic 2. |

### 13.5 Dark UI & UX Specification
1. **Courses Page (`/courses`) — Grouped by Default:**
   * Default view displays **Course Cards** (1 card per course, never mixed inner topic folders).
   * Each Course Card shows: 16:9 thumbnail (from the course's most recently played video or first video), `Local` / `Cloud` badge, Course Title (`line-clamp-2`), Exam & Subject pills, **`18 Topics • 142 Lectures`** count (`font-mono`), overall completion progress bar, live speed-adjusted remaining time, and quick actions (`Edit Course`, `Sync Folder` for Drive, `Pin`).
   * Add a subtle top-right view toggle: **`Courses (Grouped)`** *(default)* | **`All Topics (Flat)`** for users who occasionally want to filter individual topics directly.
2. **New Course Detail Page (`/courses/:courseKey`):**
   * **Header Card:** Course title, Exam/Subject/Teacher pills, overall progress bar + dynamic remaining time at `1x`, `2x`, and active speed, primary **"Resume Course"** CTA (jumps directly to the exact last-played video & timestamp in this course, or Lecture 1 of Topic 1 if unstarted), **"Edit Course"** modal (bulk updates all topics), and **"Sync Folder"** button.
   * **Topic Filter Input:** Instant filter box (`Filter topics or lectures inside this course...`).
   * **Ordered Topic Accordion List:** Lists all inner subfolders (`01 Percentage`, `02 Ratio`, etc.) in exact natural order. If a course has deep subfolders (`Arithmetic / 01 Percentage`), show the parent sub-group label cleanly above or as a subtle muted prefix (`Arithmetic ›`).
   * Each topic header shows: Topic number/title, completion count (`8 / 12`), topic progress bar, remaining time, PDF count badge, and expand/collapse chevron. Expanding a topic reveals its naturally sorted `VideoRow` list and paired PDFs; the topic containing the last-watched video is expanded by default.
   * *Zero extra clicks for flat folders:* If a Course has only 1 topic (`topicCount === 1`), clicking the Course Card opens the Course Detail Page with that topic automatically expanded (or offers a direct 1-click Play/Resume).
3. **Watch Page (`/watch/:videoId`) — Course-Aware Queue & Auto-Next:**
   * In the sticky right sidebar above the lecture queue, show a subtle breadcrumb (`<Course Title> › <Current Topic Title>`) with a clickable **Topic Switcher dropdown** (or `Topics` tab) listing every topic in the same course so the student can jump between chapters without leaving the Watch Page.
   * When the final lecture of a topic finishes and `autoplayNext` is on, Auto-Next smoothly advances to Lecture 1 of the next topic in the same course (showing `"Up Next • Topic 02: Ratio — Lecture 1"` in the 5-second countdown overlay).
4. **Folder Picker & Settings Updates:**
   * In both `ServerFolderBrowserModal` and `DriveFolderBrowserModal`, add a clean 2-option segmented selector:
     * **`Single Course`** *(Default — subfolders are topics inside this course)*
     * **`Multi-Course Library`** *(Each direct subfolder is a separate course)*
   * In `SettingsPage.tsx`, display the current mode badge (`Single Course` / `Multi-Course`) on each registered folder with a quick toggle to switch mode without re-adding the folder or losing watch history.