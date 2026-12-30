---
name: Dark UI Architect
description: Enforces PrepStream Local's strict dark-mode-only design system, YouTube LMS layout geometry, typography, and micro-interactions. Use for all frontend pages and components.
---

## Mandatory Visual System
1. **Strict Dark Tokens Only:** Never use raw `bg-white`, `bg-gray-100`, or light-mode `dark:` variants. Use CSS variables defined in `client/src/styles/index.css`:
   - Canvas: `#0B0D10` (`--bg-base`)
   - Surface / Cards / Sidebar: `#13161C` (`--bg-surface`)
   - Elevated / Modals / Hover Popovers: `#1B2029` (`--bg-elevated`)
   - Interactive Hover: `#242B37` (`--bg-hover`)
   - Borders: `1px solid #252B36` (`--border-subtle`)
   - Primary Text: `#F3F4F6` | Secondary: `#9CA3AF` | Muted: `#6B7280`
   - Primary Accent: `#3B82F6` | Complete: `#10B981` | Warning: `#F59E0B` | Progress Bar: `#EF4444`
2. **Zero White Flash:** Set `style="background-color:#0B0D10;color:#F3F4F6"` inline on `<html>` and `<body>` in `client/index.html`.
3. **Typography:**
   - Import `@fontsource/inter` and `@fontsource/jetbrains-mono` locally in `main.tsx`.
   - Every timestamp (`15:30 / 1:12:45`), speed badge (`2.5x`), duration, and percentage MUST use `font-mono tabular-nums`.
4. **YouTube Spatial Discipline:**
   - Top bar fixed `56px` height with subtle bottom border (`#252B36`) and centered `Ctrl+K` command search button.
   - Left sidebar `220px` expanded / `68px` collapsed rail.
   - Video thumbnails always strict `aspect-video` (`16:9`) with `rounded-xl`, bottom-right duration pill (`bg-black/80 text-xs font-mono`), and a bottom `3px` progress bar (`#EF4444` for in-progress, `#10B981` when completed).
   - Titles strictly `line-clamp-2` so card grids stay aligned regardless of long Hindi/English coaching filenames.
5. **Anti-Clutter UX Rules:**
   - Never stack more than 3 metadata pills on a card.
   - Provide clean dark skeleton loaders (`animate-pulse bg-[#1B2029]`) while React Query fetches—never blank white flashes or spinning full-page loaders.
   - Provide actionable empty states (e.g., if no folders exist, show a clear centered card with a primary `"Add Lecture Folder"` CTA button).
   - Custom thin scrollbars (`6px`, `#252B36` thumb, transparent track) across sidebar and playlist queue.