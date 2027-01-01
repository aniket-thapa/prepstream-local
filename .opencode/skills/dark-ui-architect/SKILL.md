---
name: Dark UI Architect
description: Strict anti-slop minimalist dark-mode design system inspired by Linear and YouTube. Enforces visual restraint, progressive disclosure, unified primitives, and responsive desktop precision across all pages.
---

## 1. Visual Restraint & Anti-Slop Law (Strictly Enforced)
1. **No Decorative Chrome:**
   - NEVER use background gradients, glowing shadows, glassmorphism blur cards, or pulsing/blinking status dots on idle UI.
   - NEVER use uppercase letter-spaced eyebrow/kicker text (`uppercase tracking-widest text-[10px]`) above headings.
   - NEVER put icons inside section headings, form labels, or every metric label. Use icons only where they genuinely aid scanning (navigation, action buttons, player controls).
   - NEVER write explanatory filler paragraphs ("Manage your study folders and configure cloud synchronization seamlessly below"). Keep UI copy terse, human, and sentence-case.
2. **Card & Border Budget:**
   - NEVER nest a bordered card inside another bordered card.
   - Separate sections using generous whitespace (`space-y-8`) or a single `1px solid var(--border-subtle)` hairline—NOT wrapping boxes.
   - Video and Course thumbnails stand directly on the canvas (YouTube style) with crisp `rounded-xl` corners and clean typography underneath—NO heavy card box wrapping every single thumbnail.
3. **Pill & Color Budget:**
   - Maximum **1 subtle badge** per card or row (e.g., a muted `Cloud` icon or `Offline` indicator). Convert all other metadata (`Subject`, `Topics`, `Lectures`, `Remaining Time`) into single-line muted dot-separated text: `Quant · 18 topics · 9h 10m left`.
   - Use `--accent-primary` (`#3B82F6`) ONLY for the primary CTA button on a screen, active focus ring, and video scrubber. Never decorate passive borders or stat icons with bright colors.
   - Use off-white `#ECEEF2` for primary text (softer than harsh `#FFFFFF` on dark screens) and `#939AA6` for secondary text.
4. **Progressive Disclosure (Zero Feature Loss, Zero Clutter):**
   - Keep every single backend feature accessible, but NEVER expose 4–5 utility buttons inline on cards or headers.
   - Expose **1 primary action** + a clean `⋯` (`MoreHorizontal`) dropdown menu for secondary actions (`Edit`, `Sync`, `Pin`, `Delete`, `Add to Playlist`).
   - Group Settings into clean horizontal tabs (`Library`, `Google Drive`, `Playback`, `Backup & Share`) instead of one long stacked scroll page.

## 2. Exact Refined Dark Palette & Typography
- `--bg-base`: `#0B0D10` (Canvas)
- `--bg-surface`: `#12151B` (Sidebar, elevated panels, Watch Queue)
- `--bg-elevated`: `#191D26` (Modals, popovers, dropdown menus, hover fill)
- `--bg-hover`: `#222733` (Interactive hover state)
- `--border-subtle`: `rgba(255, 255, 255, 0.08)` (Crisp hairline; never loud gray borders)
- `--border-strong`: `rgba(255, 255, 255, 0.14)` (Focused inputs / active cards)
- `--text-primary`: `#ECEEF2`
- `--text-secondary`: `#939AA6`
- `--text-muted`: `#636A75`
- `--accent-primary`: `#3B82F6`
- `--status-complete`: `#10B981`
- `--status-warning`: `#F59E0B`
- `--status-progress`: `#E11D48` (Slightly desaturated crimson for thumbnail watch bar)
- **Typography:** Sentence-case headings (`text-xl font-semibold tracking-[-0.015em]`), `Inter` for UI, `JetBrains Mono` (`font-mono tabular-nums`) ONLY for timestamps, speeds, and numeric durations.
- **Spacing Scale:** Stick strictly to Tailwind's standard scale (`p-3`, `p-4`, `p-5`, `gap-3`, `gap-4`, `gap-6`, `space-y-6`, `space-y-8`). Zero arbitrary pixel padding/margin classes.

## 3. Desktop Responsive Ergonomics (1280px, 1440px, 1920px, 2560px)
- **Standard Pages** (`Home`, `Courses`, `Course Detail`, `History`, `Revision Hub`, `Analytics`, `Settings`):
  - Wrap main scroll content in `w-full max-w-[1360px] mx-auto px-6 py-6 lg:px-8` so lines never stretch edge-to-edge on 1440p/4K monitors while still using space cleanly on 1366×768 laptops.
  - Use fluid CSS grids for Course/Video cards: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-5 gap-y-7`.
- **Watch Page (`/watch/:videoId`):**
  - Wrap in `w-full max-w-[1800px] mx-auto px-4 lg:px-6 py-4`.
  - Default 2-column grid adapts smoothly: `grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_420px] gap-6`.
  - Sidebar auto-collapses to the `64px` mini-rail (or overlay drawer on `< 1280px`) whenever entering `/watch/:videoId` so the video player always gets maximum horizontal real estate on laptops.
  - Queue panel height matches viewport cleanly (`lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-88px)]`) with internal scroll.

## 4. Mandatory Component Primitives (`client/src/components/ui/`)
All pages MUST reuse shared primitives instead of re-inventing inline Tailwind classes:
- `Button` (`primary`, `secondary`, `ghost`, `danger`; sizes `sm` = `h-8`, `md` = `h-9`)
- `IconButton` (fixed `h-8 w-8` or `h-9 w-9`, crisp tooltip via `title`)
- `Input` / `Select` (consistent `h-9 rounded-lg bg-[#12151B] border border-[var(--border-subtle)]`)
- `DropdownMenu` (keyboard-accessible `⋯` overflow menu for progressive disclosure)
- `Tabs` (clean underline tabs, never clunky boxed button bars)
- `Modal` (subtle backdrop blur, `max-w-lg`, crisp hairline border, Esc to close)
- `EmptyState` (minimal centered icon + 1 sentence + 1 CTA button — no box wrapper)