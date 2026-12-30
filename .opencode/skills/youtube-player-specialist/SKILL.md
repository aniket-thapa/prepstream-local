---
name: YouTube Player Specialist
description: Implements the custom HTML5 video player, 0.25x-4.0x pitch-preserved playback speed, YouTube keyboard shortcuts, A-B looping, note markers, and bulletproof sendBeacon progress saving.
---

## Player Engineering Rules
1. **Native Video + Custom Chrome:**
   - Render `<video ref={videoRef} playsInline preload="metadata" />` without the native `controls` attribute.
   - Enforce `video.preservesPitch = true` (plus `(video as any).webkitPreservesPitch = true`) whenever playbackRate changes.
   - Hard-cap playback speed between `0.25` and `4.0` (browsers mute audio above `4.0x`).
   - Presets: `0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4` + `0.1x` fine step controls.
   - Updating speed persists to `PATCH /api/playlists/:playlistId` (`preferredSpeed`).
2. **Keyboard Shortcut Guard:**
   - Ignore all player hotkeys when `document.activeElement` is `INPUT`, `TEXTAREA`, `SELECT`, or `isContentEditable`.
   - Bind exact shortcuts from `PRD.md`: `Space`/`K`, `J`/`L` (-10/+10), `Left`/`Right` (-5/+5), `Up`/`Down` (vol), `M`, `F`, `T`, `P`, `Shift+.`/`Shift+,` (0.25x), `]`/`[` (0.1x), `0-9`, `N` (pause + quick note), `A`/`B`/`Esc` (A-B loop), `Shift+N`/`Shift+P` (next/prev), `?` (help overlay).
3. **Bulletproof Timestamp Resume:**
   - Throttle `POST /api/progress` every 5 seconds during active playback; track real elapsed wall-clock `watchedDeltaSec` (clamped max 10s per tick so scrubbing never inflates study analytics).
   - Flush immediately on `pause`, `seeked`, `ended`, and component unmount cleanup.
   - Register `visibilitychange` (when `hidden`) and `pagehide` listeners calling `navigator.sendBeacon('/api/progress/beacon', new Blob([JSON.stringify(payload)], { type: 'application/json' }))`.
   - On `loadedmetadata`, seek to `urlQueryT ?? savedLastPositionSec` (unless `isCompleted` and within last 10s of video, then start at `0`). Display `"Resumed from MM:SS — [Start Over]"` toast when resuming past 5 seconds.
4. **Codec Fallback Seamlessness:**
   - If `video.isBrowserCompatible === false`, source defaults to `/api/stream/transcode/:id?start=<sec>`. Seeking re-anchors `?start=<newSec>` cleanly and keeps timeline math accurate using `streamOffsetSec + video.currentTime`.