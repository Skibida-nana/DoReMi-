# NỐT — Waveform & Artwork Interaction Specification (`NOT_WAVEFORM_AND_ARTWORK_INTERACTION_SPEC.md`)

- **Sprint:** NỐT Android UI/UX Research, Refinement & Engineering Sprint
- **Date:** 2026-12-29
- **Status:** `IMPLEMENTED & VERIFIED (EMULATOR)`

---

## 1. Architectural Separation: Static Waveform vs Realtime Visualizer

| Pipeline | Purpose | Data Source | Motion / Refresh | Forbidden Mixing |
|---|---|---|---|---|
| **Static Waveform (`HybridWaveformSeekBar`)** | Full-track seekbar (Now Playing, MiniPlayer) | Genuine full-track peaks (`NotRustBridge.analyzeAudioFile` 360 bins local; `/waveform` Host; bounded WebAudio fallback) | **Zero idle rAF.** Redraws only on resize, progress tick, hover, drag preview, or theme change | Never driven by realtime FFT; never uses random/fake bars |
| **Realtime Visualizer (`NveSpectrumCanvas`)** | Live audio-reactive spectrum (Focus Vinyl 360° rim, Orbital 360° ring & mirrored wave) | `BoundedAudioTelemetrySession` reading `NotDspAudioProcessor` 64-band log/dBFS FFT | rAF loop active only while playing & visible; halts when paused, hidden, `pureAudioRequested`, or `reducedMotion` | Never used as a static seekbar |

---

## 2. Two-Tier Mirrored Static Waveform Geometry

Inspired by SoundCloud TV's two-tier mirrored waveform and adapted to NỐT's theme system:

- **Horizon Split:** `horizonY = Math.round(canvasHeight * 0.64)`
- **Upper Tier (Primary):** `upperMaxH = horizonY - 2`; renders upward from `horizonY - upperH` with `alpha = 0.96` (played) / `0.88` (unplayed).
- **1px Horizon Gap:** Clean 1px separation at `horizonY`.
- **Lower Tier (Mirrored Reflection):** `lowerH = upperH * 0.52` (`MOBILE_WAVEFORM.mirroredLowerRatio = 0.52`), rendering downward from `horizonY + 1` with muted reflection (`alpha = 0.42` played / `0.34` unplayed).
- **Color Tokens:** Played bars use NỐT's dynamic `accentColor` (`userAccent.activeHex`); unplayed bars use theme-aware neutral (`rgba(18,21,32,0.22)` Light / `rgba(255,255,255,0.24)` Dark).
- **Playhead:** `1.5px` crisp vertical hairline at `effectiveRatio * width`.
- **Unavailable / Loading State:** Calm neutral thin center baseline (`2.5–3px` height); never blocks playback and never displays synthetic random bars.

### Responsive Hairline Sampling Density (`computeAdaptiveWaveformBarCount`)

- **Android Portrait Now Playing (`hero`, `52px` canvas / `56px` hit box):** `clamp(200, round(widthPx * 0.74), 380)` → e.g., `250–290` hairline bars (`barW ~ 0.85–1.0px`, `gap = 0.6px`).
- **Android Landscape Now Playing (`hero`):** `280–380` hairline bars.
- **Android MiniPlayer (`compact`, `16px` canvas / `44px` hit box):** `clamp(120, round(widthPx * 0.48), 200)` → e.g., `150–185` hairline bars.
- **Peak-Preserving Resampling (`resampleWaveformPeakPreserving`):**
  - Downsampling (`source.length > targetCount`): `0.78 * bucketPeak + 0.22 * bucketAvg` preserves isolated transients.
  - Upsampling (`120` Host bins → `260` columns): Catmull-Rom cubic interpolation with nearest-peak preservation (`0.96 * nearest` within `0.45` index) keeps silence quiet (`<= 0.06`) and sharp transients intact.

---

## 3. Waveform Cache & Cancellation Safety

- **Cache Key:** `${trackId}::${modifiedAtMs ?? 'na'}::${fileSizeBytes ?? 'na'}` in `BoundedWaveformCache` (48 entries RAM LRU) + native disk cache `cacheDir/waveforms/` (250 files LRU).
- **Race Protection (`MainActivity.kt` + `use-track-waveform.ts`):**
  - Native `waveformGeneration` (`AtomicLong`) increments on each `getTrackWaveform` dispatch; stale workers abort and return `reason: "SUPERSEDED"` without overwriting the active generation.
  - `use-track-waveform.ts` suppresses WebAudio fallback on `SUPERSEDED`, and retries once if an `A → B → A` return attaches to an earlier superseded promise.

---

## 4. Interactive Artwork Seeking (`AND-UI-03`)

- **State Separation:**
  1. `Preview Position` (`onSeekPreview`): Updated continuously on `pointerdown` and `pointermove` via `onSeekPreviewRef` (zero parent-re-render cancellation).
  2. `Committed Seek Position` (`onSeek`): Dispatched **exactly once** on `pointerup`.
  3. `Actual Playback Position`: Authoritative Media3 / Host position; updated only after commit.
- **Artwork Response:**
  - `now-playing-hero-artwork` (`<img>` inside `overflow-hidden` container) translates horizontally via GPU-only `transform: translate3d(dx, 0, 0) scale(1.07)` where `dx = clamp(-deltaRatio * 22.4, -16, +16)` px.
  - Ambient glow shifts subtly at `0.55 * dx`.
  - Overscan `scale(1.07)` prevents blank edges; zero image reload or re-decode occurs during drag.
  - On `pointerup` or `pointercancel`, transforms spring smoothly back (`260ms cubic-bezier(0.22, 1, 0.36, 1)`); `pointercancel` commits **0** seeks.
  - When `reducedMotion` is enabled, spatial translation is disabled while instant time + waveform preview remain active.
- **Gesture Ownership & Accessibility:**
  - `HybridWaveformSeekBar` calls `e.stopPropagation()` and is excluded from `NowPlayingPage` horizontal mode-swipe detection (`[role="slider"]`, `[data-testid="mini-player-waveform-seek"]`).
  - Complies with WCAG 2.2 `SC 2.5.7` (Dragging Movements): single tap anywhere on the waveform seeks directly without requiring dragging, and keyboard `ArrowLeft`/`ArrowRight`/`Home`/`End` are supported.

---

## 5. Landscape & Future Android TV Preparation (Spec Only)

- **Android Landscape:** Two-pane `NowPlayingPage` (`1:1` artwork left `min(62vh, 34vw)`, right zone `max-w-[480px]` with `52px` two-tier mirrored waveform + `48dp` transport).
- **Future Android TV Two-Pane Blueprint:**
  - Left pane: `1:1` artwork (`~42%` viewport width) with subtle ambient glow.
  - Right pane: Display typography (`>=28sp` title, `>=18sp` artist for 10-foot readability), full-width `HybridWaveformSeekBar` (`variant="hero"`, `64px` height, `>=400` bars), and D-pad focusable transport + discrete `±10s` D-pad Left/Right seek steps on the waveform.
  - `HybridWaveformSeekBar` is already decoupled from mobile touch-only logic and reusable on TV without rewriting the waveform renderer.
