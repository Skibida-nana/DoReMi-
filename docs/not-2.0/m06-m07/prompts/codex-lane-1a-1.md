You are the Core Engineering Lead (Codex) working in ANTIGRAVITY_CODEX_COLLABORATIVE mode on NOT 2.0 M06 Final Stabilization.

STRICT FILE OWNERSHIP (DO NOT EDIT ANY OTHER FILES):
- G:\Source code DoReMi\src\shared\utils\lyrics-parser.ts
- G:\NOT-Android-Phone\src\shared\utils\lyrics-parser.ts
- G:\Source code DoReMi\tests\lyrics-normalization-ux01.test.ts (create)
- G:\NOT-Android-Phone\tests\lyrics-normalization-ux01.test.ts (create)
- G:\Source code DoReMi\src\renderer\src\utils\dynamic-color.ts
- G:\Source code DoReMi\src\renderer\src\utils\adaptive-artwork.ts
- G:\NOT-Android-Phone\src\renderer\src\utils\dynamic-color.ts
- G:\NOT-Android-Phone\src\renderer\src\utils\adaptive-artwork.ts
- G:\Source code DoReMi\native\crates\not-connect\src\server.rs (only verify/fix CORS Access-Control-Allow-Origin on artwork HTTP responses if missing)
- G:\Source code DoReMi\tests\adaptive-artwork-theme-ux10.test.ts (create)
- G:\NOT-Android-Phone\tests\adaptive-artwork-theme-ux10.test.ts (create)
- G:\Source code DoReMi\src\renderer\src\utils\audio-telemetry.ts
- G:\Source code DoReMi\src\renderer\src\components\NveSpectrumCanvas.tsx
- G:\Source code DoReMi\tests\windows-visualizer-continuity-ux11.test.ts (create)

DO NOT touch MiniPlayer.tsx, HybridWaveformSeekBar.tsx, waveform-seek.ts, release/v1.2.0/, or any UI page files.

TASKS:
1. UX-01 — Enhanced LRC Parsing & Unified Lyrics Normalization (Windows + Android):
   - Audit both `lyrics-parser.ts` files. Android currently does NOT strip `<mm:ss.xxx>` word timestamps, and neither strips structural speaker/voice prefixes (`v1:`, `v2:`, `bg:`, `[bg:...]`) or rejoins split syllable fragments (`<03:13.136>như<03:13.450>ng`) cleanly.
   - Keep all existing exported types/functions working (`parseLyrics`, `groupTimedLyrics`, `findActiveLyricGroupIndex`, etc.) AND add `normalizeLyricsDocument(raw, ctx?)` returning structured `NormalizedLyricsContract` with `lineTimestampSec`, `words?`, `voice?`, `cleanText`, `metadata`, `trackId`, `sourceId`, `lyricsVersion`.
   - Strip `<mm:ss.xxx>` word tags from `cleanText` while preserving `words[]` metadata. Rejoin split syllables accurately without inserting spurious spaces inside words, while preserving real spaces between words.
   - Strip speaker prefixes (`v1:`, `v2:`, `bg:`, `f:`, `m:`, `duet:`) ONLY at the structural start of timed/enhanced lines (never strip mid-sentence colons like `Chapter 1: ...` or `03:00`). Unwrap `[bg:...]` cleanly.
   - Handle duplicate/multiple line timestamps (`[00:10.00][01:20.50]Text`), `[offset:±ms]`, Unicode Vietnamese, CRLF/LF, malformed input gracefully without crash/hang.
   - Create `tests/lyrics-normalization-ux01.test.ts` in both repos testing all 9 fixture categories.

2. UX-10 Core — True Artwork Adaptive Theme & Monochrome Accuracy (Windows + Android):
   - Root cause: B&W/grayscale artwork with slight JPEG chroma noise or small logo triggers false chromatic bucket + saturation boost (`clamp(s, 0.34, 0.72)`), turning B&W covers bright green! Also missing/CORS-failed artwork falls back to vivid purple/green.
   - Fix `dynamic-color.ts` and `adaptive-artwork.ts` in both repos:
     - Ignore outer 4% border pixels to avoid edge artifacts.
     - Compute RGB channel spread `chroma = (max - min) / 255` alongside HSL saturation.
     - Classify as `isMonochrome = true` when >= 85% of valid pixels have `chroma < 0.09` (or `s < 0.12`), OR weighted mean chroma < 0.065, OR total chromatic pixel weight < 8%.
     - When monochrome: force neutral high-contrast palette (`darkToneS = 0`, `lightToneS = 0`, `midToneS = 0`, neutral zinc/silver `dominant`/`secondary`/`glowRgb`/`darkZoneAccentHex`/`lightZoneAccentHex`/`focusAccentHex`) — ZERO green/purple tint.
     - When chromatic: pick dominant & secondary by weighted chromatic area without over-amplifying faint pastels.
     - Add `NEUTRAL_ADAPTIVE_FALLBACK_PALETTE` for missing/failed artwork in adaptive mode so failed decode never flashes bright green/purple.
     - Check `native/crates/not-connect/src/server.rs` artwork route for CORS headers (`Access-Control-Allow-Origin`) so Android WebView canvas `getImageData` does not taint.
     - Create `tests/adaptive-artwork-theme-ux10.test.ts` in both repos testing B&W, noisy gray, gray+3% green watermark, red, blue, yellow, pastel, multicolor, missing artwork, and stale cache isolation.

3. UX-11 — Windows Visualizer Continuity on Mode Switch:
   - Root cause: `NveSpectrumCanvas` unmounts/remounts on Standard <-> Focus Vinyl <-> Orbital mode switch, destroying `BoundedAudioTelemetrySession` and resetting `smoothedRef`/`fluidSmoothedRef` to 0 -> visible 1-3 frame flash.
   - In `audio-telemetry.ts`: add `ContinuousSpectrumStateStore` with ref-counted telemetry subscription (150ms grace period on last unmount so mode switches keep telemetry alive!) and shared `smoothedBands`, `fluidSmoothedBands`, `peakHold`, `trackId`, `lastActiveAtMs`. Reset ONLY on real stop/silence/track change, NEVER on mode unmount/resize.
   - In `NveSpectrumCanvas.tsx`: seed local smoothing refs immediately from `ContinuousSpectrumStateStore` on mount/variant switch and draw frame 1 synchronously without clearing to blank or resetting amplitude to 0. Preserve exact Sound Wave / Sound Fluid calibration constants!
   - Create `tests/windows-visualizer-continuity-ux11.test.ts` testing continuity across unmount/remount mode switches.

Run targeted `npx tsx --test` on your new tests in both repos (and `cargo test -p not-connect` if `server.rs` was edited) and report exact file paths, changes, and test results.
