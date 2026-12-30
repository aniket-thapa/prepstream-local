---
name: Session QA Verifier
description: Runs mandatory end-of-phase verification checks (TypeScript, build, API smoke tests, offline audit) and updates PROGRESS.md accurately. Use at the end of every build phase.
---

## End-of-Phase Audit Checklist
Execute every step in order and report actual command outputs:
1. **Static Type Safety:**
   - Run `npm run typecheck` across both `/server` and `/client`. Zero errors allowed.
2. **Offline & Dark-Mode Integrity Scan:**
   - Search `client/index.html` and `client/src/` for `http://`, `https://`, `fonts.googleapis`, or CDN URLs. Zero external runtime asset URLs allowed (localhost/LAN links excepted).
   - Confirm no light-mode classes (`bg-white`, `text-black`) accidentally crept into main surfaces.
3. **Live Runtime Smoke Test:**
   - Start the server briefly (or test against running server), hit `GET /api/health` and the new phase's key endpoints using `curl`, and verify HTTP status codes and JSON shape (no BigInt crashes, no 500s).
   - Stop any temporary background test server process cleanly afterward.
4. **Production Build Check (Phase 3+):**
   - Run `npm run build` and verify `server/public/index.html` and `server/dist/index.js` compile cleanly.
5. **Update `PROGRESS.md`:**
   - Check off only items that actually passed verification.
   - Append a dated Session Log entry listing files created/edited, commands run, and any remaining caveats.