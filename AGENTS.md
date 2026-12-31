# PrepStream Local — OpenCode Agent Rules

## 1. Mandatory Session Start Protocol
Before editing or creating any file in a session:
1. Read `PROGRESS.md` completely to see what is done, what failed, and what the current active phase is.
2. Read the exact section of `PRD.md` covering the current phase.
3. Load the relevant project skill(s) from `.opencode/skills/` using the `skill` tool before writing code:
   - Backend, Prisma, streaming, sync, or watcher work -> `backend-media-engineer`
   - Frontend UI, Tailwind styling, layout, or pages -> `dark-ui-architect`
   - Video player, speed, shortcuts, A-B loop, or resume beacon -> `youtube-player-specialist`
   - Finishing a phase or auditing bugs -> `session-qa-verifier`
   - Google Drive OAuth, selective Drive sync, or Drive streaming proxy -> `gdrive-cloud-sync`

## 2. Zero-Hallucination Rules (Strict)
- NEVER invent npm packages, version numbers, or APIs from memory. Check `package.json` and installed `node_modules` types first.
- NEVER claim a feature works until you actually run the verification commands (`npm run typecheck`, `npm run build`, or live HTTP/curl tests) and inspect the real terminal output.
- NEVER skip or stub functions with `// TODO`, `// implement later`, or mock arrays when `PRD.md` requires real persistence.
- NEVER use external CDNs, Google Fonts links, or online image URLs. The app MUST be 100% offline.
- NEVER add light mode or a theme toggle. Dark mode only (`#0B0D10` canvas).
- NEVER use `fluent-ffmpeg` (unmaintained) or `chokidar` glob patterns (removed in v4). Use `node:child_process` (`execFile`/`spawn`) and JS extension filtering.
- NEVER run destructive filesystem commands on user lecture folders. Only touch files inside this repo and `./data/`.
- Local library features MUST remain 100% offline with zero external CDNs or Google Fonts. The ONLY permitted outbound server-side network calls are Google OAuth / Drive API v3 calls explicitly triggered for `sourceType === "GDRIVE"` roots.

## 3. Architecture & Coding Guardrails
- **Monorepo:** Strict TypeScript in both `/server` and `/client`.
- **SQLite Safety:** Always initialize `PRAGMA journal_mode = WAL;`, `PRAGMA busy_timeout = 5000;`, and `PRAGMA foreign_keys = ON;`.
- **BigInt Safety:** Convert all Prisma `BigInt` fields (`fileSizeBytes`) to `Number` before `res.json()`.
- **Path Security:** Never accept raw file paths in streaming endpoints. Stream strictly by DB `id` and verify `path.resolve(filePath)` starts with a registered `RootFolder.absPath`.
- **Sorting:** Always use `new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })` for lectures.
- **Unicode Paths:** Always pass arguments as string arrays to `execFile`/`spawn`, never shell-interpolated strings.

## 4. Phase Scope & Session Exit Protocol
- Work ONLY on the single phase requested in the user's prompt. Do NOT jump ahead to future phases.
- Before ending ANY session, you MUST:
  1. Run `npm run typecheck` (both workspaces) and fix every TypeScript error.
  2. Run `npm run build` if frontend/server build artifacts exist.
  3. Update `PROGRESS.md` with completed tasks, files created/modified, test results, known issues, and the exact next starting point.