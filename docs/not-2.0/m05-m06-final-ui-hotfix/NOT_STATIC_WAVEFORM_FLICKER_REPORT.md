# NỐT 2.0 — Static Waveform Flicker Root Cause & Resolution (HOTFIX-01)

## 1. Affected Surfaces
- Windows MiniBar (`g:\Source code DoReMi\src\renderer\src\components\HybridWaveformSeekBar.tsx`)
- Android MiniBar & Android Standard Now Playing (`G:\NOT-Android-Phone\src\renderer\src\components\HybridWaveformSeekBar.tsx`, `use-track-waveform.ts`, `android-media-adapter.ts`)

## 2. Root Causes Verified in Source Code
1. **250 ms Cache-Key Churn (Android):**
   - `android-media-adapter.ts` assigned `modified_at_ms: t.dateAdded ?? Date.now()` and `use-track-waveform.ts` defaulted `modifiedAtMs || Date.now()`. Every playback tick (~250 ms) generated a new `Date.now()` value, invalidating `buildWaveformCacheKey` and flipping state back to loading/null repeatedly during playback (and stopping when paused).
2. **Single-Canvas Full Redraw on Time Updates (Windows & Android):**
   - `HybridWaveformSeekBar.tsx` cleared and redrew all waveform bars on the visible `<canvas>` whenever `currentTimeSec` or `progressRatio` changed, causing subpixel aliasing shimmer and frame drops.

## 3. Architecture Fix
1. **Deterministic Identity Keys:** Changed `android-media-adapter.ts` to `modified_at_ms: t.dateAdded ?? 0` and `use-track-waveform.ts` to `modifiedAtMs || 0`.
2. **Two-Layer Offscreen Static Canvas Cache (`HybridWaveformSeekBar.tsx`):**
   - `unplayedLayerRef` and `playedLayerRef` (plus `previewLayerRef` for drag preview) pre-render the bar geometry ONLY when `bars`, `size`, `dpr`, or theme/accent colors change.
   - Playback progress updates (`currentTimeSec`) run a lightweight synchronous `useLayoutEffect` clip + `drawImage` composite with physical pixel snapping (`Math.round(x * dpr) / dpr`) and **zero `requestAnimationFrame` loops**.
3. **Fallback Stability:** When waveform peaks are pending, a steady neutral track is shown without alternating between waveform and fallback.

## 4. Motion Burst Verification
- **Windows:** `01-minibar-library-dark-1440x900-f1..f4.png` — Round 3A verified 100% identical bar geometry across frames while playhead advanced.
- **Android MiniBar:** `01-android-minibar-f1..f4.png` — Round 3C verified `Dynamic_24bit_96k` playhead advancing cleanly with zero bar height flicker.
- **Android Standard Now Playing:** `02-android-now-playing-f1..f4.png` — Round 3D verified `0:10 -> 0:11 -> 0:12` advancement with 100% stable high-density bars.
