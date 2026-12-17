# NVE_FIX1_ROOT_CAUSE_REPORT.md — Confirmed Root Causes & Fixes

## NVE-BUG-005 — Orbital Vinyl Cannot Be Opened
- **Confirmed Root Cause:** Persisted `nvePreferences.orbitalEnabled: false` (from `NVE-IMP-02`) was preserved by `normalizeNvePreferences()` (`presentation-lifecycle.ts`), causing `uiStore.setNowPlayingMode('orbital')` to pass `allowOrbital = false` to `normalizeNowPlayingDisplayMode()` and silently fall back to `'standard'`.
- **Modified Files:** `src/renderer/src/utils/presentation-lifecycle.ts`, `src/renderer/src/stores/ui-store.ts`
- **Fix:** `normalizeNvePreferences()` now migrates any legacy `orbitalEnabled: false` to `true` without resetting unrelated preferences, and `uiStore.setNowPlayingMode()` allows `'orbital'` unconditionally.

## NVE-BUG-004 — Spectrum Flickers at Start Then Becomes Inactive
- **Confirmed Root Causes:**
  1. `NveSpectrumCanvas.tsx` placed `requestAnimationFrame(drawFrame)` behind `if (shouldContinue || hasResidual)` — when playback started (`loading`/`buffering` or `AudioContext` resuming) and `sample.available` was `false` on frame 1, `shouldContinue` was `false` and the `rAF` loop terminated permanently.
  2. `NveSpectrumCanvas.tsx` `useEffect` depended on reactive props (`accentColor`, `glowRgb`, `centerX`, `centerY`, `radiusPx`, `isPlaying`), tearing down `BoundedAudioTelemetrySession` and cancelling `rAF` on theme crossfades or state updates.
  3. Linear bin mapping mapped 0–24 kHz linearly across all bars, leaving ~84% of bars above 4 kHz near zero.
- **Modified Files:** `src/renderer/src/components/NveSpectrumCanvas.tsx`
- **Fix:** Moved reactive props into `latestRef` so `useEffect([visible, variant, barCount])` never disposes mid-playback; kept `rAF` alive while mounted; switched to perceptual logarithmic frequency mapping (`24 Hz – 16 kHz`); added rate-limited `window.__NVE_SPECTRUM_DIAG__`.

## NVE-BUG-001 & NVE-BUG-002 — Now Playing Layout & Background Contrast
- **Confirmed Root Causes:**
  1. `NowPlayingPage.tsx` still rendered the legacy diagonal `clipPath` dark/light split (`now-playing-diagonal-backdrop`) and `rightZoneScopedVars` forced dark text (`lightZoneTextPrimary: #222326`) onto dark surfaces.
  2. `now-playing-standard-layout` placed artwork on the left and text/lyrics on the right instead of the V5 left-text/lyrics, right-artwork orientation.
- **Modified Files:** `src/renderer/src/pages/NowPlayingPage.tsx`
- **Fix:** Removed `now-playing-diagonal-backdrop` in Mode A, replaced with continuous theme-aware `now-playing-editorial-backdrop`, unified `rightZoneScopedVars` to `--text-primary`/`--text-secondary`/`--text-muted`, and restored V5 Left-Text/Lyrics + Right-Artwork orientation with `min-h-0` responsive sizing.

## NVE-BUG-003 — Focus Vinyl Composition & Adaptive Background
- **Confirmed Root Cause:** Bright/high-contrast artworks (e.g., white background with red subject) showed distracting detail behind Focus lyrics without sufficient blur/scrim separation.
- **Modified Files:** `src/renderer/src/pages/NowPlayingPage.tsx`, `src/renderer/src/utils/focus-radial-layout.ts`
- **Fix:** Added stronger `blur-2xl scale-112` detail suppression + directional `focus-contrast-scrim` over the right title/lyrics zone while keeping actual album artwork as the atmosphere source, and adjusted Orbital `centerY` (`0.43 * vh`) to prevent footer collisions.
