# TASK 1 — STRICT FOCUS VINYL VISUAL BASELINE & REGRESSION FORENSICS
## `PHASE-6.6.7-UAT-FIX3` · Stage A Deliverable (Antigravity)

- **Date**: `2026-12-01`
- **Author**: `Antigravity` (`ui_implementation_owner` & `coordination_owner`)
- **Original Approved Source Checkpoint**: Git `HEAD` `2ae4607` (`backups/phase-6.6.7-pre-uat-fix2-checkpoint/`), preserving the exact Focus Vinyl radial geometry introduced in `b5f3cb7` (`v1.0.0-rc.2`) plus valid Phase 6.6.7 LRC timestamp/track-binding guards.
- **Pre-FIX3 Working Tree Backup**: `backups/phase-6.6.7-pre-uat-fix3-checkpoint/` (`40` files + `286`-entry SHA-256 manifest).
- **Synthetic App Visual Baselines on Disk**:
  - **Original Approved Arc Layout (`2ae4607`)**: [`qa/logs/phase667-visual-final/focus-lyrics-local-dark.png`](../../qa/logs/phase667-visual-final/focus-lyrics-local-dark.png)
  - **Regressed FIX2-R2 Layout (Rejected)**: [`qa/logs/fix2-visual-r2-final/focus-lyrics-local-dark.png`](../../qa/logs/fix2-visual-r2-final/focus-lyrics-local-dark.png)

---

## 1. Visual Reference Priority Hierarchy (Source of Truth)

| Priority | Reference | Role | Verdict |
|---:|---|---|---|
| **1 (Highest)** | **Reference A — `XOAY VÒNG`** *(User-provided physical screenshot)* | Visual source of truth for original Arc Geometry, Curved Information Alignment, Typography Hierarchy, Opacity Gradient, Tonearm/Vinyl composition, and Track Info ↔ Lyrics cohesion | **MANDATORY TARGET** |
| **2** | **Original Source Implementation (`2ae4607` / `b5f3cb7`)** | Exact mathematical algorithms in `focus-radial-layout.ts`, `vinyl-geometry.ts`, `NowPlayingPage.tsx`, `FocusMinimalLyrics.tsx`, `VinylTurntable.tsx` | **RESTORE & PRESERVE** |
| **3** | **Approved UI Design System** (`.ai-context/UI_DESIGN_SYSTEM.md`) | Semantic tokens (`styles/index.css`), tabular numerals, adaptive artwork scrims, accessibility (`prefers-reduced-motion`) | **PRESERVE** |
| **4** | **Technical Functional Fixes (6.6.7 + FIX2)** | Pre-first-timestamp `-1` guard, stale-safe `trackId` lyrics lock, `overflowWrap: 'anywhere'`, `VinylTurntable` suppression trace, geometry-aware multiline height solver | **KEEP / INTEGRATE** |
| **5 (Rejected)** | **Reference B — `CHUÔNG BÁO THỨC (sáng rồi)`** *(FIX2-R2 physical screenshot)* | Demonstrates the rejected global horizontal right-shift, flattened vertical column, detached track/lyrics composition, and scrollbar box | **REMOVE REGRESSION** |
| **Bug Repro** | **Reference C — `Em Vẫn Cần Anh`** *(Client physical screenshot)* | Demonstrates 2-line active lyric (`"Buồn là khi mình đau mà lại chẳng hề thấy / tiếc nuối"`) overlapping `next1` (`"Sao em vẫn cần anh?"`), plus Client playback state stuck off-playing (`▶` shown & tonearm parked outward while audio plays at `1:44 / 4:02`) | **FIX WITHOUT ALTERING ARC** |

---

## 2. Original Focus Vinyl Design Forensics (`2ae4607` / `b5f3cb7`)

### 2.1. Core Component & Utility Map
1. **`src/renderer/src/pages/NowPlayingPage.tsx`**:
   - Mounts a **single persistent `<LiveVinylTurntable />`** (`VinylTurntable`) shared across Standard 3-Zone Now Playing and Focus Vinyl (`zIndex: 20`, translated to `(placement.translateX, placement.translateY)` and GPU-scaled by `placement.scale` so toggling Standard ↔ Focus produces zero DOM remount or rotor angle jump).
   - Mounts `<section data-testid="now-playing-focus-showcase">` (`fixed inset-0 overflow-hidden`, `zIndex: 25`) containing three fixed radial groups:
     - **Group A** (`focus-group-track-identity`): Track Title (`<h1>`) + Artist (`<button>`).
     - **Group B** (`focus-group-playback-interaction`): 5 compact Sample-2 transport controls (`Shuffle`, `Prev`, `Play/Pause`, `Next`, `Options`) + `LiveNowPlayingProgressBar` (`variant="focus"`).
     - **Group C** (`focus-group-lyrics`): `<FocusMinimalLyrics key={activeTrackId} />` rendered strictly when `isLrcLyrics === true`.
2. **`src/renderer/src/utils/vinyl-geometry.ts`**:
   - Normalized `1100 × 1000` coordinate space centered at `(500, 500)`:
     - `VINYL_RING_RADIUS = 482`, `VINYL_DECK_RADIUS = 448`, `VINYL_PLATTER_RADIUS = 434`, `VINYL_DISC_RADIUS = 418`, `VINYL_LABEL_RADIUS = 146`, playable grooves `[182, 392]`.
     - Top-entering metallic S-curve tonearm pivoting around `TONEARM_PIVOT_X = 768, TONEARM_PIVOT_Y = 24`, base stylus tip `(793, 636)`:
       - **Playing (`ratio ∈ [0, 1]`)**: `angleDeg = 1 + ratio * 11` (`+1°..+12°`), stylus tracks inward across playable grooves (`r ≈ 312 → 208`), staying strictly **inside** the outer vinyl rim and progress arc!
       - **Paused**: `angleDeg = -20°` (`r ≈ 508 > 482`), resting outside the progress ring (artistic left-arc framing seen in paused Reference A).
       - **Disc Swap**: `angleDeg = -26°` (`scale = 1.028`).
3. **`src/renderer/src/utils/focus-radial-layout.ts`**:
   - **`computeUnifiedVinylPlacement`**:
     - Focus black disc target diameter: `1.50 * vh` (`vw >= 1280`) or `1.28 * vh` (`vw < 1280`), bounded by `minRightContentWidth` (`max(460, round(vw * 0.44))` on desktop) and `safeGapFocus` (`66px` at `>=1440`, `54px` at `>=1120`, `34px` below).
     - Focus vinyl center: `focusCenterX = round(0.25 * focusLabelRadiusPx)` (~`65.9%` circular label area visible inside `x >= 0`), `focusCenterY = round(vh * 0.505)`.
     - Focus Adaptive Progress Arc radius: `focusArcRadiusPx = discRadiusPx + arcOffsetPx` (`arcOffsetPx = round(clamp(14, vh * 0.02, 24))`).
   - **`computeVinylRadialChordX(yPos, centerX, centerY, guideRadius)`**:
     - Exact right-hand circular chord $x(y) = c_x + \sqrt{R^2 - (y - c_y)^2}$ for $|y - c_y| \le 0.88 R$, with smooth tangent continuation beyond `0.88 R`.
   - **`computeFocusRadialLayout`**:
     - `minGapPx = vw >= 1440 ? 70 : vw >= 1120 ? 56 : 34`; `guideRadius = focusArcRadiusPx + minGapPx`; `contentRightLimitPx = round(vw * 0.948)`.
     - **Vertical stack cohesion**: Centers `Group A + gap(22–26px) + Group B + gap(12–15px) + Group C` around `targetCenterYBias = vh * 0.48` (with lyrics) or `vh * 0.46` (no lyrics), clamped to `topSafeMin = max(48, round(vh * 0.068))`.
     - **Curved Horizontal Anchors**:
       - `groupALeft`: `guideXAtY(titleMidY) + 12`, locally cleared against `focusArcRadiusPx + minGapPx` at Group A's actual `Y` span.
       - `artistRadialOffsetPx`: `round(clamp(minSafeArtistOffset, guideXAtY(artistMidY) - guideXAtY(titleMidY) + min(6, titleFontPx * 0.055), 24))` — shifts Artist slightly rightward down the upper-hemisphere chord toward the equator!
       - `groupBLeft`: `max(groupBSafeMin + 14, groupALeft + 22, round(guideXAtY(groupBMidY) + 18))` — sits furthest right near the convex `0.505 * vh` equator!
       - `lyricsBaseLeft` (`groupCLyrics.baseLeftPx`): `max(centerLyricSafeMin + 12, round(guideXAtY(centerLyricMidY) + 14))`, `maxWidthPx = clamp(300, contentRightLimitPx - lyricsBaseLeft, 640)`.
     - **Compact Fallback (`vw < 980`)**: Clean 5-slot layout (`isCompactFallback: true`) when viewport is narrower than `980px`.

### 2.2. Original Per-Slot Curved Lyrics Geometry, Typography & Opacity Gradient
- **Responsive Odd Slot Window**:
  - `9` slots on spacious desktop (`vw >= 1360` and vertical room fits `geom9 + 52px`),
  - `7` slots default desktop (`Reference A — XOAY VÒNG`),
  - `5` slots on shorter viewports (`vh < 610` or tight vertical budget),
  - `3` slots emergency fallback only when extreme multi-line groups exceed `maxWindowHeightPx`.
- **Typography Distance Hierarchy (`--font-lyrics`)**:
  | Distance `\|slotDelta\|` | Desktop Font Size | Compact (`<980px`) | Font Weight | Color Token | Opacity |
  |---:|---|---|---|---|---:|
  | `0` (`current`) | `clamp(27px, 1.70vw, 32px)` | `25px` | `650` | `focusTextPrimary` | `1.00` |
  | `1` (`prev1`/`next1`) | `clamp(20px, 1.24vw, 24px)` | `20px` | `500` | `focusTextSecondary` | `0.66` |
  | `2` (`prev2`/`next2`) | `clamp(18px, 1.02vw, 20px)` | `16px` | `400` | `focusTextMuted` | `0.44` (`0.42` compact) |
  | `3` (`prev3`/`next3`) | `clamp(16px, 0.91vw, 18px)` | — | `400` | `focusTextMuted` | `0.29` |
  | `4` (`prev4`/`next4`) | `clamp(14px, 0.80vw, 16px)` | — | `400` | `focusTextMuted` | `0.20` |
  - Bilingual secondary lines (`subIdx >= 1`): `max(12, slotFontSize - 5)px`, weight `400`, `leading-[1.24]`, `opacity-84`.
- **Per-Slot Arc Horizontal Displacement (`dxPx`)**:
  - Evaluated at each slot's real vertical center `slotMidY = groupTopPx + yPx + height * 0.45`:
    $$\text{rawDx} = \text{computeVinylRadialChordX}(\text{slotMidY}, c_x, c_y, R_{\text{guide}}) - \text{computeVinylRadialChordX}(\text{centerAbsY}, c_x, c_y, R_{\text{guide}})$$
  - Locally guarded at `[yPx, yPx + height]` against `focusArcRadiusPx + max(24, minGapPx - 14) - baseLeftPx`, bounded to `[-44px, +34px]`.
  - Because `Group C` starts just below Group B (near `y ≈ 0.46–0.52 * vh`) and extends downward (`y > 0.505 * vh`):
    - Upper context lines (`prev3..prev1`) sit closer to the equator (`dxPx > 0`, stepping rightward up toward `1:16` of the progress bar),
    - Active line (`current`, `slotDelta = 0`) anchors at `dxPx ≈ 0` (or local `minSafeDx`),
    - Lower context lines (`next1..next3`) follow the lower circle chord **inward to the left** (`dxPx < 0`, e.g. `-10px` → `-24px` → `-40px`), hugging the lower-right Vinyl contour!
- **Original 2D Radial Motion & Vinyl Spin**:
  - Stage container: `relative w-full overflow-visible` (`height: ${stageHeightPx}px`) — **NEVER** a scrollbar box!
  - Slot elements: `absolute top-0 left-0` positioned via GPU `transform: translate3d(${dxPx}px, ${renderYPx}px, 0)` with `transition: transform ${activeTransitionDuration}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${round(activeTransitionDuration * 0.88)}ms cubic-bezier(0.22, 1, 0.36, 1)`.
  - Includes transient `exiting-top` / `exiting-bottom` items (`opacity: 0`) and 1-frame `requestAnimationFrame` entrance offset (`±24px`) so lines glide continuously along the 2D arc without popping.
  - Vinyl rotor (`.lp-vinyl-rotor`): `lp-vinyl-spin` `1.8s linear infinite` (`33⅓ RPM`), controlled strictly via `animationPlayState: shouldSpin ? 'running' : 'paused'` on a single permanent DOM node.

---

## 3. Forensic Analysis of Regressions & Bugs

### 3.1. Why FIX2-R2 Broke the Design (`UI-REGRESSION-01` — Reference B)
FIX2-R2 introduced **three destructive layout changes** across `FocusMinimalLyrics.tsx`, `NowPlayingPage.tsx`, `vinyl-geometry.ts`, and `scripts/capture-rc9-ui-baseline.cjs`:
1. **Global Swept-Tonearm Clamping (`safeInsetPx`)**:
   - Added `computeVinylTonearmRightEdge(stageLeft, stageHeight)` computed at the `-26°` outward disc-swap angle (`TONEARM_SWAP_ANGLE_DEG`), producing a viewport X coordinate `~140–220px` to the right of `groupCLyrics.baseLeftPx`.
   - Clamped every slot with `const dxPx = Math.max(safeInsetPx, layoutPos.dxPx)`.
   - Since original `layoutPos.dxPx ∈ [-44, +34]` while `safeInsetPx ≈ 140..220`, **every single slot received the exact same constant `dxPx = safeInsetPx`**, completely erasing the negative lower-chord curve and positive upper-chord curve, flattening all 7 lines into a straight vertical column, and shoving Group C far to the right of Group A & Group B (`Reference B`).
2. **Normal-Flow + Scrollable Container Replacement**:
   - Replaced `overflow-visible` + `absolute top-0 left-0` + `translate3d(dxPx, renderYPx, 0)` with `overflow-y-auto` (`scrollbarWidth: 'thin'`) + `position: relative` (`marginLeft: dxPx, marginTop: gap`).
   - Rendered a visible scrollbar on desktop (`fix2-visual-r2-final/focus-lyrics-local-dark.png`) and destroyed the 2D radial glide animation (`transform` transition and `exiting-top`/`exiting-bottom` slots were deleted).
3. **Overly Broad Automated Bounding-Box Gate**:
   - `scripts/capture-rc9-ui-baseline.cjs` checked axis-aligned `getBoundingClientRect()` intersection against `<g data-testid="vinyl-tonearm-assembly">`. Because the rotated diagonal tonearm SVG spans from top pivot `(768, 24)` down to the headshell, its axis-aligned bounding box covers a wide rectangle over the left side of the viewport, artificially penalizing the approved `Reference A` composition.

### 3.2. Why Original `2ae4607` Overlapped on Multi-Line Lyrics (`UI-BACKLOG-06` — Reference C)
Forensic trace of `FocusMinimalLyrics.tsx` + `focus-radial-layout.ts` at `2ae4607` identified **four compounding geometry causes**:
1. **Read/Write Width-Bucket Cache Key Mismatch (`#1 Root Cause`)**:
   - In `computeAdaptiveMultilineLyricLayout`, `measureSlot(idx, d, d < 0 ? 6 : 0)` looked up cached height using `availW = maxWidthPx - (d < 0 ? 6 : 0)` (`READ_KEY = idx:fontPx:bucket(availW)`).
   - After computing `dxPx`, `positionsByDelta` set `pos.widthPx = maxWidthPx - Math.max(0, dxPx)`, and `useLayoutEffect` stored the measured DOM height under `WRITE_KEY = idx:fontPx:bucket(pos.widthPx)`.
   - Whenever `dxPx` shifted `pos.widthPx` into a different `16px` bucket than `approxDxWidth` (e.g., `d = -1` with `dxPx = +20..+34px`, or `d = 0` on laptop DPI/viewports where `minSafeDx > 8px`), **`measureSlot` missed the cache on every render** and remained permanently stuck on `estimateLyricGroupHeightPx`!
2. **Heuristic Under-Estimation + `.block` Overriding `line-clamp-3`**:
   - `estimateLyricGroupHeightPx` assumed `0.52 * fontPx` per Latin/Vietnamese character and capped `maxLines = isCenter ? 3 : 2`.
   - Meanwhile, `.lp-lyrics-text` uses `text-wrap: pretty` (breaking lines earlier to prevent orphan words like `"tiếc nuối"` in Reference C) and bold `fontWeight: 650` (`~0.58–0.62 em` width), AND Tailwind `.block` overrode `.line-clamp-3`, allowing 4–6 lines in DOM while the heuristic only reserved 1–3 lines — placing `next1` (`"Sao em vẫn cần anh?"`) directly on top of wrapped line 2 (`"tiếc nuối"`).
3. **Missing `ResizeObserver` & Font-Ready Re-Measurement on Absolute Slots**:
   - `2ae4607` only measured once inside `useLayoutEffect` without observing element resize, font load completion (`document.fonts?.ready`), or DPI/zoom reflows.
4. **Single-Pass `Y → X → Width` Coupling**:
   - Because `slotWidthPx` depends on `dxPx` and `dxPx` depends on `yPx`, `computeAdaptiveMultilineLyricLayout` needs a bounded 2-pass convergence (`Pass 1: initial Y & dxPx → exact slotWidthPx` → `Pass 2: re-evaluate measured/estimated heights at exact slotWidthPx → final non-overlapping Y & arc dxPx`) with exact cache key `(groupIndex, fontSizePx, Math.round(slotWidthPx))`.

### 3.3. Client Vinyl Not Spinning & Tonearm Occlusion Coupling (`UI-BACKLOG-01` + `Reference C`)
- In **Reference C (`Em Vẫn Cần Anh` at `1:44 / 4:02`)**, while audio was playing on Client:
  - Group B's center button displayed **`▶` (Play)** instead of **`⏸` (Pause)**,
  - The Vinyl rotor was stationary (`shouldSpin = false`), AND
  - The Tonearm was parked outward at **`-20°`** over the left edge of the Lyrics instead of tracking on the grooves (`+1°..+12°`)!
- All three visual symptoms share a single upstream trigger in `NowPlayingPage.tsx`:
  ```ts
  const isActuallyPlaying = Boolean(localTrack && playback.status === 'playing');
  ```
- During Remote HTTPS streaming, `audio-engine.ts` transitions `this.status = 'loading'` on `waiting` events (or transport recovery) while `audio.paused === false` and audio continues/resumes progressing at low `readyState`.
- **Stage D → Stage E Contract Requirement**: Codex (Stage D) must establish an authoritative playback state contract distinguishing `USER_INTENDS_TO_PLAY`, `MEDIA_ACTUALLY_PLAYING`, `MEDIA_BUFFERING`, and `USER_PAUSED` so Stage E (Antigravity) keeps the Tonearm on the grooves during active playback/transient buffering and drives `.lp-vinyl-rotor` accurately whenever media is genuinely playing!

---

## 4. Stage E Restoration Plan (Owned by Antigravity After Codex Completes Stages B–D)

### Files Scheduled for Stage E UI Restoration
1. **`src/renderer/src/components/FocusMinimalLyrics.tsx`**:
   - Restore original `2ae4607` `overflow-visible` stage, `absolute top-0 left-0` slot positioning, GPU `translate3d(dxPx, renderYPx, 0)` + `opacity` transitions, and transient `exiting-top`/`exiting-bottom` arc glide items.
   - Remove `tonearmRightPx`, `safeInsetPx`, `overflow-y-auto`, and normal-flow `marginLeft`/`marginTop`.
   - Remove artificial `line-clamp-3`/`line-clamp-2` truncation on active/visible slots so 1–4+ wrapped lines render completely without clipping while adapting visible slot count (`9 → 7 → 5 → 3`) cleanly within `availableVerticalPx`.
   - Measure actual rendered `<button>` height via `ResizeObserver` + `useLayoutEffect` + `document.fonts?.ready` keyed by `(groupIndex, Math.round(fontSizePx), Math.round(slotWidthPx))` with bounded revision guard (zero layout thrashing / zero infinite loops) and clean observer disconnect on unmount.
2. **`src/renderer/src/utils/focus-radial-layout.ts`**:
   - Upgrade `computeAdaptiveMultilineLyricLayout` with a bounded 2-pass `Y ↔ dxPx ↔ widthPx` arc solver and realistic `text-wrap: pretty` / bold-Vietnamese fallback height estimation (no 3-line hard cap) so even first-paint pre-measurement frames avoid overlap while preserving 100% of the original `computeVinylRadialChordX` curve, font hierarchy, and opacity gradient.
3. **`src/renderer/src/pages/NowPlayingPage.tsx`** & **`src/renderer/src/components/VinylTurntable.tsx`**:
   - Remove `tonearmRightPx` prop wiring from `NowPlayingPage.tsx` (preserving `key={activeTrackId}` and stale-safe `resolvedLyrics`).
   - Integrate Codex's Stage D authoritative playback state contract for `VinylTurntable` rotation (`1.8s/rev`) and tonearm groove tracking while preserving `rotorRef` / `data-vinyl-suppression` diagnostics and `prefers-reduced-motion`.
4. **`src/renderer/src/utils/vinyl-geometry.ts`**, **`tests/vinyl-geometry.test.ts`**, **`scripts/capture-rc9-ui-baseline.cjs`**:
   - Clean up unused global tonearm exclusion helper/test or scope strictly to diagnostic telemetry without pushing Lyrics off the arc; replace global bounding-box `tonearmIntersections` failure gate with exact Task 1 geometry invariants (`UNINTENDED_LYRIC_OVERLAP = 0`, `UNINTENDED_TEXT_CLIPPING = 0`, `ORIGINAL_ARC_GEOMETRY = PRESERVED`, `ORIGINAL_INFORMATION_HIERARCHY = PRESERVED`, `GLOBAL_LYRICS_HORIZONTAL_SHIFT = NOT_INTRODUCED`).
