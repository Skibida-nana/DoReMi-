# NVE_DESIGN_SPEC.md — NỐT Now Playing & Vinyl Experience Specification

> **Identity:** `nốt. — YOUR MUSIC YOUR WORLD`  
> **Direction:** Cinematic Editorial Minimalism (*Less interface, more music*)  
> **Local Authoritative Baselines:**  
> - NVE Master Implementation Directive (User Request, `2026-12-17`)  
> - [`design-system/not-immersive-editorial/MASTER.md`](../../design-system/not-immersive-editorial/MASTER.md) (`v2.0`)  
> - Stable Focus Vinyl UI (`NowPlayingPage.tsx`, `FocusMinimalLyrics.tsx`, `VinylTurntable.tsx`, `qa/ui-baseline/rc9-uat-fix.3/focus-vinyl-dark.png`)  
> **Missing External References (Recorded per Section 03):** `NVE-10 Prototype V5`, 10 external visual references, standalone `NVE-12` spec file.

## 1. Three Listening Modes (Single Playback Session & Audio Engine)
| Mode | ID | Design Identity | Composition & Key Elements |
|---|---|---|---|
| **Mode A — Now Playing** | `'standard'` | Cinematic Editorial | Large dominant album artwork, strong editorial title typography (adaptive to long titles), minimal metadata, lyrics visible by default (active highlight, subtle prev/next, clickable sync, compact empty state with import/edit), optional horizontal audio spectrum, complete transport, adaptive album colors, no excessive cards/permanent sidebars. |
| **Mode B — Focus Vinyl** | `'focus'` | Immersive Radial Experience | **Retains & refines Stable Focus Vinyl** (never Orbital): oversized left-cropped vinyl disc, asymmetric radial layout, horizontal readable lyrics (5/7/9 lines, collision-free), layered full-screen album artwork blurred atmosphere, refined 2.5D vinyl & tonearm materials, visible-arc audio-reactive spectrum (separate from progress arc), compact radial controls with auto-hide secondary chrome. |
| **Mode C — Orbital Vinyl** | `'orbital'` | Geometric Minimalism | Large centered vinyl disc, full 360° radial spectrum, restrained geometric orbit lines, separate title/artist safe zone, minimal technical annotations, optional lyrics (preserving centered composition), adaptive light/dark themes, minimal controls, strong negative space. |

## 2. Atmosphere & Personalization Precedence
1. User theme (`dark` / `light` / `themeFollowSystem`) and `--user-accent` remain foundational.
2. Custom background (`homeBackgroundMode === 'custom'` + `customBackgroundUrl`) is respected per `MASTER.md` 7-layer architecture.
3. Artwork-derived atmosphere (`adaptive-artwork.ts` + blurred current track artwork + contrast-protection scrim + ambient glow) drives Mode A/B/C when artwork is available; theme-based fallback when missing.

## 3. Motion Tokens (Initial Targets)
- Micro-interaction: `120 ms` · Glass popover: `220 ms` · Floating panel: `280 ms` · Typography reveal: `350 ms` · Mini Player expansion: `420 ms` · Vinyl mode transition: `550 ms` · Atmosphere transition: `850 ms` · Physical disc swap: `~1,100 ms` · Radial lyric transition: `250–400 ms`.
- All animations must be interruptible, reversible, Reduced-Motion compatible, suspended when hidden/minimized, and decoupled from audio execution timing.
