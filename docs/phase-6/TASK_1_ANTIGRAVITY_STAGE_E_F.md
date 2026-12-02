# TASK 1 — ANTIGRAVITY STAGE E IMPLEMENTATION & STAGE F VISUAL REVIEW
## `PHASE-6.6.7-UAT-FIX3` · Hybrid Handoff to Codex (`Stages F–G`)

- **Date**: `2026-12-01`
- **Author**: `Antigravity` (`ui_implementation_owner` & `coordination_owner`)
- **Git Base**: `2ae46070c3f7bd89aaa6630ece1e543a6d0fcea2` (`feature/phase-6.5-resource-power-management`)
- **Compiled Driver SHA-256 (`out/main/index.js`)**: `7330bcee6c75eec8ac706883a0532a2a71e276b52e2bcdc093f4e41f5f43bfc3`
- **Stage E Visual & Geometry Evidence**: [`qa/logs/fix3-visual-stage-e/manifest.json`](../../qa/logs/fix3-visual-stage-e/manifest.json) (`20` screenshots + `14` viewport/zoom cases + `6` FIX3 fixtures + `4` live resize checks + `51` rAF transition frames + `prefers-reduced-motion` check)
- **Stage F Visual Review Verdict**: **`VISUAL_APPROVED_WITH_NOTES`** *(Lab UI & Electron GUI `PASS`; physical Windows OS DPI & 2-PC Remote HTTPS UAT remain `AWAITING_PHYSICAL_RETEST` after Stage G packaging)*

---

## 1. Stage E Implementation Summary (Exact Diff Scope)

### 1.1. Restoring Focus Vinyl Arc Geometry & Solving Multi-Line Overlap (`UI-REGRESSION-01` & `UI-BACKLOG-06`)
1. **[`src/renderer/src/utils/focus-radial-layout.ts`](../../src/renderer/src/utils/focus-radial-layout.ts)**:
   - Preserved `100%` of the original `b5f3cb7` / `2ae4607` Focus Vinyl mathematical baseline (`computeUnifiedVinylPlacement`, `computeVinylRadialChordX`, `computeFocusRadialLayout`, typography distance hierarchy, opacity gradient, and per-slot circular chord `dxPx ∈ [-44, +34]`).
   - Added `quantizeLyricSlotWidthPx(widthPx)` (`8px` quantization `>= 160px`) used identically by both `computeAdaptiveMultilineLyricLayout` (`READ_KEY`) and `FocusMinimalLyrics` (`WRITE_KEY`), eliminating the width-bucket cache-key mismatch identified in Stage A.
   - Upgraded `estimateLyricGroupHeightPx` with word-boundary + `text-wrap: pretty` + bold `650` Vietnamese/CJK + unspaced `overflow-wrap: anywhere` line estimation and removed the artificial `3`-line/`2`-line hard cap.
   - Upgraded `computeAdaptiveMultilineLyricLayout` to run a bounded **2-pass `Y ↔ dxPx ↔ widthPx` convergence** per candidate odd slot count (`9 → 7 → 5 → 3`, plus `1` emergency micro-viewport fallback at `<= 600px` effective height when a `5+`-line group fills the stage), guaranteeing zero vertical overlap without altering the radial arc curve.
2. **[`src/renderer/src/components/FocusMinimalLyrics.tsx`](../../src/renderer/src/components/FocusMinimalLyrics.tsx)**:
   - Restored exact `2ae4607` stage (`relative w-full overflow-visible`, zero scrollbar container) and `absolute top-0 left-0` slot `<button>` elements driven by GPU `transform: translate3d(${renderDxPx}px, ${renderYPx}px, 0)` + `opacity` transitions and transient `exiting-top` / `exiting-bottom` items.
   - Removed all `FIX2-R2` regressions: `tonearmRightPx` prop, `safeInsetPx` global horizontal shift, `overflow-y-auto`, normal-flow `marginLeft`/`marginTop`, and `line-clamp-3`/`line-clamp-2` active lyric truncation.
   - Added bounded `ResizeObserver` (`<= 4` stabilization passes per layout signature, cleanly disconnected on unmount), `document.fonts.ready` / `loadingdone` cache invalidation, `matchMedia('(resolution: ...dppx)')` zoom/DPI invalidation, and a 1-frame `requestAnimationFrame` `growthStartYByGroup` guard so newly promoted multi-line active lyrics never overlap adjacent slots during frame `0` of font-size expansion.
3. **[`src/renderer/src/utils/vinyl-geometry.ts`](../../src/renderer/src/utils/vinyl-geometry.ts)**:
   - Removed unused `computeVinylTonearmRightEdge` helper added in `FIX2-R2`; preserved all turntable radii, groove tracking angles (`+1°..+12°`), pause angle (`-20°`), and disc-swap angle (`-26°`, `TONEARM_SWAP_LIFT_SCALE`).

### 1.2. Authoritative Playback State & Vinyl/Tonearm Integration (`UI-BACKLOG-01`)
4. **[`src/renderer/src/components/VinylTurntable.tsx`](../../src/renderer/src/components/VinylTurntable.tsx)**:
   - Added optional `playbackActivity?: PlaybackActivity` and `keepTonearmOnGroove?: boolean`.
   - `.lp-vinyl-rotor` (`1.8s linear infinite`) spins strictly when `isPlaying && effectivePhase === 'idle' && vinylAnimationEnabled && !reducedMotion`.
   - Tonearm stays seated on playable grooves (`+1°..+12°`) when `isPlaying || keepTonearmOnGroove` (preventing outward `-20°` snaps onto Lyrics during transient Remote HTTPS buffering/seeking/recovery while `intendsToPlay === true`), and parks at `-20°` when genuinely paused/idle/ended/stopped.
   - Exposes exact `data-vinyl-suppression` (`reduced-motion`, `disabled-or-hidden`, `disc-swap`, `activity-<state>`, `media-not-playing`) and records `playbackTrace` diagnostics when opt-in trace is active.
5. **[`src/renderer/src/pages/NowPlayingPage.tsx`](../../src/renderer/src/pages/NowPlayingPage.tsx)** & **[`src/renderer/src/stores/player-store.ts`](../../src/renderer/src/stores/player-store.ts)**:
   - Wired `isActuallyPlaying` (`playback.activity === 'playing'`), `hasPlayIntent` (`playback.intendsToPlay`), and `isTonearmEngaged` (`isActuallyPlaying` or `hasPlayIntent` during `starting | buffering | seeking | recovering`) into `<LiveVinylTurntable />` and Focus/Standard transport buttons; updated `playerActions.togglePlayPause()` to inspect `state.intendsToPlay`.
   - Preserved `key={activeTrackId}` on `<FocusMinimalLyrics />` and `useActiveLyricGroupIndex(lyricGroups, activeTrackId)` (`UI-BACKLOG-05` pre-first-timestamp `-1` and track-ID lock).

---

## 2. Three-Way Same-Fixture Visual Comparison & Reference Verification

| Candidate / Reference | Screenshot Artifact | Observed Layout & Verdict |
|---|---|---|
| **Reference A (`XOAY VÒNG` — User Approved)** | User attachment (`media_1796108657560_d4c64d71.jpg`) | Curved 7-slot radial arc (`prev3..next3`), bold 2-line active lyric, gradual size/opacity taper, lower lines tucking left along Vinyl contour. **Target Design.** |
| **Original Baseline (`2ae4607`)** | [`qa/logs/phase667-visual-final/focus-lyrics-local-dark.png`](../../qa/logs/phase667-visual-final/focus-lyrics-local-dark.png) | Authentic curved radial arc, no scrollbar, cohesive Group A/B/C alignment (had latent multiline cache-key bug on physical Client). |
| **Rejected `FIX2-R2` (`Reference B`)** | [`qa/logs/fix2-visual-r2-final/focus-lyrics-local-dark.png`](../../qa/logs/fix2-visual-r2-final/focus-lyrics-local-dark.png) | **REGRESSED**: Shoved ~`180px` right into a narrow straight vertical column with visible scrollbar (`overflow-y-auto`). |
| **`FIX3` Stage E (Same Fixture)** | [`qa/logs/fix3-visual-stage-e/focus-lyrics-local-dark.png`](../../qa/logs/fix3-visual-stage-e/focus-lyrics-local-dark.png) | **RESTORED**: Matches `2ae4607` & Reference A radial arc (`dxValues = [0, -29, -42]`, `hasScrollbar = false`, `overlaps = 0`, `clippedButtons = 0`). |
| **`FIX3` 1-Line Paused (`Reference A` Mirror)** | [`qa/logs/fix3-visual-stage-e/focus-fix3-arc-1line-paused-dark.png`](../../qa/logs/fix3-visual-stage-e/focus-fix3-arc-1line-paused-dark.png) | **PASS**: 7 curved slots (`dx = +7, +8, +7, 0, -14, -25, -37`), tonearm parked at `-20°` (`needleOnGrooves = "false"`), rotor `"paused"` (`activity-paused`). |
| **`FIX3` 1-Line Playing** | [`qa/logs/fix3-visual-stage-e/focus-fix3-arc-1line-playing-dark.png`](../../qa/logs/fix3-visual-stage-e/focus-fix3-arc-1line-playing-dark.png) | **PASS**: 7 curved slots, tonearm tracking inward on playable grooves (`needleOnGrooves = "true"`), rotor `"running"` (`1.8s`). |
| **`FIX3` 2-Line Active (`Reference C` Repro)** | [`qa/logs/fix3-visual-stage-e/focus-fix3-multiline-2line-dark.png`](../../qa/logs/fix3-visual-stage-e/focus-fix3-multiline-2line-dark.png) | **PASS**: 2-line wrapped bold Vietnamese active lyric (`y = 138`) cleanly clears `next1` (`y = 226`, `88px` span) along curved arc (`dx = +12, +13, +11, 0, -17, -30, -44`), `overlaps = 0`. |
| **`FIX3` 4+ Line Active + CJK** | [`qa/logs/fix3-visual-stage-e/focus-fix3-multiline-4line-dark.png`](../../qa/logs/fix3-visual-stage-e/focus-fix3-multiline-4line-dark.png) | **PASS**: Adaptive 5-slot window (`y = 0, 44, 235, 274, 308`, `dx = +5, 0, -27, -41, -44`), full multi-line text visible (`clippedButtons = 0`, `overlaps = 0`). |
| **`FIX3` Unsynced TXT & No-Lyrics** | [`focus-fix3-unsynced-txt-dark.png`](../../qa/logs/fix3-visual-stage-e/focus-fix3-unsynced-txt-dark.png), [`focus-fix3-no-lyrics-dark.png`](../../qa/logs/fix3-visual-stage-e/focus-fix3-no-lyrics-dark.png) | **PASS**: Focus mode hides unsynced/empty Group C cleanly and vertically centers Group A + Group B along the upper/mid Vinyl arc. |

---

## 3. Stage E Automated & Real Electron GUI Matrix (`qa/logs/fix3-visual-stage-e/manifest.json`)

### 3.1. Viewport × Chromium Zoom/DPR Matrix (`14/14 PASS` in Real Electron GUI)
> **Provenance Note**: Measured in real Electron GUI via `win.setContentSize(w, h)` + `win.webContents.setZoomFactor(zoom)` (`devicePixelRatio = zoom`). Native Windows OS Display Scaling (`100% / 125% / 150%` physical monitor settings) is **not** claimed from Chromium zoom simulation and remains in the Physical Windows UAT checklist.

| Requested `[W, H, Zoom]` | Effective CSS `[W × H]` | `dpr` | Visible Groups | `dxValues` (`px`) | Overlaps | Clipped | Horiz Overflow | Scrollbar | Global Shift | Hierarchy |
|---|---|---:|---:|---|---:|---:|---:|---|---|---|
| `1024 × 600 @ 0.80` | `1280 × 750` | `0.80` | `3` | `[0, -38, -44]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1024 × 600 @ 0.90` | `1137 × 666` | `0.90` | `3` | `[0, -44, -44]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1024 × 600 @ 1.00` | `1024 × 600` | `1.00` | `1` | `[0]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1060 × 650 @ 1.15` | `922 × 565` | `1.15` | `2` | `[0, -44]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1280 × 720 @ 1.00` | `1280 × 720` | `1.00` | `3` | `[0, -38, -44]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1280 × 720 @ 1.10` | `1164 × 655` | `1.10` | `3` | `[0, -44, -44]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1280 × 720 @ 1.25` | `1024 × 576` | `1.25` | `1` | `[0]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1366 × 768 @ 1.00` | `1366 × 768` | `1.00` | `3` | `[0, -29, -42]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1600 × 900 @ 1.00` | `1600 × 900` | `1.00` | `3` | `[0, -17, -26]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1600 × 900 @ 1.25` | `1280 × 720` | `1.25` | `3` | `[0, -38, -44]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1920 × 1080 @ 1.00` | `1920 × 1080` | `1.00` | `3` | `[0, -30, -43]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `1920 × 1080 @ 1.50` | `1280 × 720` | `1.50` | `3` | `[0, -38, -44]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `2560 × 1440 @ 1.00` | `2560 × 1440` | `1.00` | `3` | `[0, -22, -31]` | `0` | `0` | `0` | `false` | `false` | `true` |
| `2560 × 1440 @ 1.50` | `1707 × 960` | `1.50` | `3` | `[0, -28, -40]` | `0` | `0` | `0` | `false` | `false` | `true` |

### 3.2. Motion, Resize, Accessibility & Playback Runtime Checks
- **Active Lyric Transition rAF Sampling (`500ms`)**: `51` animation frames sampled during multiline → single-line transition, **`0` frame overlaps**.
- **Live Window Resize (`multiline-4line`, no reload)**: `1024×600` (`0` overlaps) → `1280×720` (`0` overlaps, `dx=[13, 0, -44]`) → `1920×1080` (`0` overlaps, `dx=[8, 0, -41, -44, -44]`) → `1366×768` (`0` overlaps, `dx=[5, 0, -27, -41, -44]`).
- **Compact Viewport (`1060×650 @ 115%`)**: `count = 3`, `outside = 0` (improved from `outside = 1` in `FIX2-R2`), `overlaps = 0`.
- **Vinyl Runtime (`Local` & `LAN` Search)**: `moving = true`, `rotorContinued = true` (distinct non-`none` CSS matrix transform across `450ms`), `paused = true` on Pause, `duration = "1.8s"`, `preFirstHighlight = "-1"`, `continued = "Baseline Dusk"`, `staleAfterContinue = false`.
- **OS `prefers-reduced-motion` Emulation**: `reduce` → `playState = "paused"`, `suppression = "reduced-motion"`; restored `no-preference` → `playState = "running"`, `suppression = null`.
- **Targeted Electron Automated Suite**: `30 / 30 PASS` (`0` fail, `0` skip) across `vinyl-geometry.test.ts`, `phase4-adaptive-vinyl-typography.test.ts`, `phase667-fix3-focus-vinyl-ui.test.ts`, `phase611-fixes-and-playback.test.ts`, `phase2-playback-queue.test.ts`; `npm.cmd run lint` `PASS`; `npm.cmd run build` `PASS`; `git diff --check` `PASS`.

---

## 4. Stage F (Part 1) — Antigravity Focused Visual Review

```yaml
reviewer: Antigravity
stage: F (Part 1 — Visual & Design Preservation Review)
verdict: VISUAL_APPROVED_WITH_NOTES
blocking_visual_defects: 0
```

### Structured Visual Checklist
1. **Original Arc-Following Geometry (`UI-REGRESSION-01`)**: **PASS** — `safeInsetPx` global shift and `overflow-y-auto` column completely removed; upper/center/lower chord offsets match `2ae4607` and **Reference A (`XOAY VÒNG`)**.
2. **Typography Hierarchy & Opacity Gradient**: **PASS** — Distance-based sizes (`27–32px` bold `650` center → `20–24px` → `18–20px` → `16–18px` → `14–16px`) and opacities (`1.00 → 0.66 → 0.44 → 0.29 → 0.20`) preserved verbatim.
3. **Multi-Line Non-Overlap (`UI-BACKLOG-06`)**: **PASS** — `1–4+` wrapped Vietnamese, English, CJK, bilingual, and unspaced lines render without overlap or active-line truncation across all `14` viewport/zoom cases and `51` transition frames.
4. **Vinyl Rotor & Tonearm Groove Continuity (`UI-BACKLOG-01`)**: **PASS** — Rotor spins smoothly at `1.8s/rev` when `activity === 'playing'`, respects `prefers-reduced-motion`, and Tonearm stays on playable grooves during active playback intent with transient buffering/seeking/recovery.
5. **Protected Unrelated Screens**: **PASS** — `home-dark.png`, `home-light.png`, `library-dark.png`, `library-light.png`, `mini-player-dark.png`, `queue-dark.png`, `settings-dark.png`, and `server-dark.png` verified in `qa/logs/fix3-visual-stage-e/` with zero layout regression.
6. **Review Notes (Non-Blocking Lab Boundaries for Physical UAT)**:
   - Native Windows OS Display Scaling (`100% / 125% / 150%`) and physical 2-PC Remote HTTPS playback/Vinyl/Lyrics behavior (`Em Vẫn Cần Anh`, `XOAY VÒNG`, `Love Option`, `DNA`) remain `AWAITING_PHYSICAL_RETEST` on the packaged `FIX3` installer/portable candidate.

---

## 5. Handoff to Codex (`Stage F Part 2` & `Stage G`)

All UI files are now **released** to Codex under Single-Writer discipline (`.ai-context/TASK_1_COORDINATION.md`). Codex owns:
1. **Stage F (Part 2)**: Technical, playback state contract, resource/listener lifecycle (`ResizeObserver` cleanup, bounded passes), security & integration review of the combined Stages B–E diff.
2. **Stage G**:
   - Audio byte/PCM SHA-256 parity check,
   - Phase 6.5 resource benchmark (`25/25`) & before/after comparison against `FIX2-R2`,
   - Full `npm.cmd run test:electron` suite (`0` fail, `0` skip) with real FFmpeg/codecs env,
   - Fresh packaging into `release/v1.0.0-rc.9-phase66-uat-fix.3/` (preserving all prior `release/v1.0.0-rc.1..rc.9*` directories untouched) + packaged EXE smoke/verification + `SHA256SUMS.txt`,
   - Final `docs/phase-6/PHASE_6.6.7_UAT_FIX3_REPORT.md` & `docs/phase-6/PHASE_6.6.7_UAT_FIX3_WINDOWS_UAT.md`, `.ai-context/*` sync, and final Safe Windows Sleep check.
