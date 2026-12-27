# NỐT 2.0 — M05-R01 ALAC Autoplay Resolution Report (`M04-R20-ALAC-AUTOPLAY`)

## 1. Root Cause Identified
In `tauri-m04/src/main.tsx` and `tauri-m04/src/MiniPlayerRoot.tsx`, ES static `import` hoisting evaluated `player-store.ts` -> `getAudioEngine()` -> `createBrowserNativeAudioTransport()` **before** top-level `installTauriLosslessApi()` executed. As a result, `NativeAudioAdapter.transport` bound to `null` (`capabilities.enabled = false`), forcing ALAC tracks (including `(bé)`) to fall back to WebView2 `HTMLAudioElement`, which threw `ERR_ALAC_DECODE`. Additionally, `main.tsx` delayed `playerActions.initializeNativeAudio()` by 450ms inside `applyQueryDirectivesForVerification()`.

## 2. Fix Implemented
1. Created `tauri-m04/src/bootstrap-tauri-api.ts` executing `installTauriLosslessApi()` as an import-time side effect.
2. Imported `'./bootstrap-tauri-api'` as **line 1** of `tauri-m04/src/main.tsx` and `tauri-m04/src/MiniPlayerRoot.tsx` before any store or renderer module imports.
3. Initiated `playerActions.initializeNativeAudio().then(() => playerActions.setPlaybackEngineMode('native'))` immediately at module load in `main.tsx` and awaited `nativeAudioBootPromise` before `?autoplay=1`.
4. Updated `isNativeCandidateCodec` in `src/renderer/src/player/audio-engine.ts` (gated on `isTauriRuntime()`) to route all 7 Rust-supported codecs (`FLAC`, `ALAC`, `WAV/PCM`, `MP3`, `AAC/M4A`, `OGG/Vorbis`, `OPUS`) through Native Rust `PlaybackEngine` in Tauri while leaving Electron unit tests untouched.

## 3. Verification Evidence
- `npm.cmd run build --prefix tauri-m04` (`tsc --noEmit && vite build`): exit 0.
- `npm.cmd run lint` & `npx.cmd tsx tests/fix1-protected-parity.test.ts`: 4/4 PASS.
- Live packaged M05 WebView2 capture (`scripts/m05/capture-m05-visual-and-alac.mjs`): `03-now-playing-standard-alac.png` rendered `ALAC (Lossless) · 16-bit / 44.1 kHz · 925 kbps` with synced lyrics and **0 `ERR_ALAC_DECODE`** errors across all 6 runs (`docs/not-2.0/m05/evidence/m05-alac-verification.json`).
