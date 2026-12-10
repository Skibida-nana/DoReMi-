# NALI-UAT-FIX1 — Consolidated Owner Review Report

- **Workstream:** `NALI-UAT-FIX1` (Remediation for `NRC-08` / `NRC-09` Product Owner UAT)
- **Date:** `2026-12-05`
- **Branch / Base Commit:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`, with working-tree fixes)
- **Final Verdict:** `NALI_UAT_FIX1_COMPLETE_PHYSICAL_UAT_REQUIRED`
- **Hardware Status:** `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_10_NOT_STARTED`
- **Original Product Owner UAT:** `29 PASS / 3 FAIL / 0 N/A / 1 NOT_RUN` (33 scenarios) + separate `Minified React error #185` on Audio Lab (`NALI_PRODUCT_OWNER_UAT_NEEDS_FIX`, `NRC_09_PRODUCT_OWNER_UAT_PASS_WITH_TECHNICAL_OPEN_ITEMS`).
- **Execution Note:** External `codex-cli` (`0.172.0`) hit its account usage limit at `2026-12-05T11:34:44Z` (`qa/logs/nali-uat-fix1/codex-fix1-exec.log`), so full investigation, fixes, Rust/Renderer/Packaged E2E tests, packaging, and reporting were completed directly in this session.

---

## 1. Issue Summary & Root Causes

| Issue | Owner Report | Confirmed Root Cause | Actual Fix | Automated Evidence | Physical Status |
| --- | --- | --- | --- | --- | --- |
| **NALI-FIX-01** | `Minified React error #185` / Error Boundary on Audio Lab | `NativeAudioAdapter.getSnapshot()` returned a fresh object literal + cloned `outputDevices` array on every call (`useNativeAudioState()` via `useSyncExternalStore` -> `The result of getSnapshot should be cached to avoid an infinite loop` -> `Maximum update depth exceeded`). | Cached `cachedSnapshot` in `NativeAudioAdapter`, updated only in `emitSnapshot()`, made `setPureAudioConflict()` idempotent, and used Native `sampleRateHz` in `AudioLabPage.tsx`. | `tests/nrc08-renderer-dsp.test.ts` (`3/3 PASS`), `scripts/nrc09-uat-fix1/verify-packaged-ui.mjs` (`0` console errors, `0` exceptions across 3 nav rounds, screenshot `qa/logs/nali-uat-fix1/fix1-packaged-audiolab.png`). | `PHYSICAL_UAT_REQUIRED` |
| **NALI-FIX-02** | Graphic EQ 10 band `FAIL` | Audio Lab crash (`NALI-FIX-01`) blocked the 10-band fader page; additionally `AudioEngine` sent an unnecessary `setDsp` to the outgoing generation before `openTrack`, and rapid slider drags were not coalesced. | Fixed `NALI-FIX-01`, added `stageDspSettings` before `openTrack`, and added in-flight `setDsp` coalescing in `NativeAudioAdapter`. | Rust `graphic_eq_all_10_bands_and_bypass` (`31..16000 Hz`, ±6 dB, `< 0.35 dB` error on real sine PCM) + `original-native-output.json` (`+6 dB -> 5.998 dB`). | `PHYSICAL_UAT_REQUIRED` |
| **NALI-FIX-03** | Parametric EQ 8 band `FAIL` | Same Audio Lab crash blocked the 8-band Parametric UI; `AudioLabPage` also read `dsp.sampleRate` (`0 -> 48000`) instead of Native `signalPath.pcm.sampleRateHz`. | Fixed `NALI-FIX-01` and wired `effectiveSampleRate` to `nativeAudio.signalPath?.pcm?.sampleRateHz` when Native owns playback. | Rust `parametric_eq_all_6_filter_types` (`Peaking`, `LowShelf`, `HighShelf`, `LowPass`, `HighPass`, `Notch` verified on real sine PCM). | `PHYSICAL_UAT_REQUIRED` |
| **NALI-FIX-04** | Click/pop when toggling EQ `FAIL` | In WebAudio `AudioDspGraph.transitionEqBranch`, `param.value = target` immediately after `linearRampToValueAtTime` snapped the gain instantaneously, AND `syncEqRoutingAndParams` mutated `parametricFilters[i].type` from `highpass` to `peaking` while `parametricBranchGain` was still `1.0` (`maxStep = 0.25` in `web-audio-before.json`). Rust `not-audio` already uses a 20 ms linear crossfade (`max_step < 0.001`). | Removed `param.value = target` snap and skipped mutating filter params when `!this.settings.enabled` in `src/renderer/src/player/audio-dsp.ts`. | `web-audio-before.json` (`maxStep: 0.25, passed: false`) -> `web-audio-after.json` (`maxStep: 0.000372, differenceEnergy: 0.000093, passed: true`); Rust `eq_toggle_transition_eliminates_step_click` (`max_step < 0.001`). | `PHYSICAL_UAT_REQUIRED` |
| **NALI-FIX-05** | Preamp & Auto Headroom `NOT_RUN` | No defect found in Preamp (`10^(db/20)`) or AutoHeadroom (`Plan::new` 120-point log sweep peak cap). | Verified via Rust numerical + PCM tests; kept Owner UAT status as `NOT_RUN`. | Rust `preamp_auto_headroom_and_replay_gain_accuracy` PASS (`0 dB`, `±6 dB`, overlapping `+6 dB` boost capped `<= 0.25 dB`). | `NOT_RUN` (`PHYSICAL_UAT_REQUIRED`) |

---

## 2. Source Changes

| File | Change | Reason |
| --- | --- | --- |
| `src/renderer/src/player/native-audio-adapter.ts` | Cached `cachedSnapshot` (`buildSnapshot()`), idempotent `setPureAudioConflict`, `stageDspSettings`, in-flight `setDsp` coalescing | Fix `NALI-FIX-01` (`React #185`), prevent stale-generation `setDsp` before `openTrack`, bound slider IPCs |
| `src/renderer/src/player/audio-engine.ts` | Use `stageDspSettings` before `openTrack` | Avoid sending new track's ReplayGain to retiring track generation |
| `src/renderer/src/pages/AudioLabPage.tsx` | Use `nativeAudio.signalPath?.pcm?.sampleRateHz` when `activeEngine === 'native'` | Accurate Nyquist / Bode curve in Hi-Res Native mode |
| `src/renderer/src/player/audio-dsp.ts` | Remove `param.value = target` snap after `linearRampToValueAtTime`; keep filter types/gains untouched when `!enabled` during branch crossfade | Fix `NALI-FIX-04` WebAudio EQ toggle step click (`0.25 -> 0.000372`) |
| `native/crates/not-audio/tests/dsp.rs` | Added 4 DSP PCM tests (all 10 Graphic bands, all 6 Parametric types, EQ toggle transient, Preamp + AutoHeadroom) | Regression coverage for `NALI-FIX-02..05` |
| `tests/nrc08-renderer-dsp.test.ts` | Added `getSnapshot()` reference stability & `setDsp` coalescing test | Regression coverage for `NALI-FIX-01` |
| `scripts/nrc09-uat-fix1/{electron-builder.yml,build.ps1,verify-packaged-ui.mjs}` | Separate FIX1 experimental packaging & CDP UI E2E script | Build & verify `NOT NRC-09 NALI UAT FIX1 Experimental.exe` |

---

## 3. Verification Summary (All Run After Final Code Edit)

| Suite / Check | PASS | FAIL | SKIP | Notes |
| --- | ---: | ---: | ---: | --- |
| Rust (`fmt --check`, `clippy --offline --locked --all-targets -- -D warnings`, `cargo test --offline --locked -- --include-ignored`) | 26 | 0 | 0 | +4 new DSP PCM tests |
| TypeScript `npm run lint` (`tsc --noEmit`) | PASS | 0 | 0 | 0 errors |
| Production `npm run build` + `docs:sync -- --check` + `codecs:verify` | PASS | 0 | 0 | Verified |
| Full Node Suite (`npm test`, FFmpeg 9.1, concurrency=4) | 358 | 0 | 11 | `qa/logs/nali-uat-fix1/full-node-test.log` |
| Full Electron Suite (`npm run test:electron`, FFmpeg 9.1) | 358 | 0 | 11 | `qa/logs/nali-uat-fix1/full-electron-test.log` |
| Electron SQLite + NRC-09 Library (`nrc09-library-query`, `library-service`, `database`) | 7 | 0 | 0 | 50k IPC reduction `99.95%` |
| Packaged `NOT NRC-09 NALI UAT FIX1 Experimental.exe` (`smoke-electron` disabled & enabled) | PASS | 0 | 0 | Both `DOREMI_ENABLE_NATIVE_AUDIO=0` and `1` |
| Packaged Audio Lab UI E2E (`verify-packaged-ui.mjs`) | PASS | 0 | 0 | 3 nav rounds, Graphic & Parametric mounted, 0 console/runtime errors |
| WebAudio Toggle Transient (`scripts/nali-fix1/web-audio.cjs`) | PASS | 0 | 0 | `maxStep: 0.25 -> 0.000372` |

### Artifact SHA-256 Verification
- `release/v1.0.0/NOT-1.0.0-x64-setup.exe`: `3B42FDDAB987B4344758C9EAB9E09B5E47EAD9B41F00EDF2462A0A6234C59AF1` (**PRESERVED**)
- `release/v1.0.0/NOT-1.0.0-x64-portable.exe`: `E6CC411E451FA024DC1F5116C71C0967B42B8CDF15E08E461A89365613D70092` (**PRESERVED**)
- `release/v1.0.0/NOT-1.0.0-x64-portable.zip`: `E29BD55EFC4C446391AF2E00C84C34933CC25872E50FF849277F55BCF901EC7E` (**PRESERVED**)
- `qa/packaged/nrc04/win-unpacked/NOT NRC-04 Experimental.exe`: `83F7388D39235BCAD58F8D50C0ABD95F91DEDF9B9C641D7AC51E118BBE0EECE3` (**PRESERVED**)
- `qa/packaged/nrc07/win-unpacked/NOT NRC-07 IRO Experimental.exe`: `76112DE9612029AC2A72ED2B895C5D31B8A9E5916F7C51DCDA83642CD17F1C91` (**PRESERVED**)
- `qa/packaged/nrc09/win-unpacked/NOT NRC-09 NALI Experimental.exe`: `30F624B36B33B9E689D609214B9B0A4684D04F9EB20B27E13015D3FEBF2D1669` (**PRESERVED**)
- `qa/packaged/nrc09-uat-fix1/win-unpacked/NOT NRC-09 NALI UAT FIX1 Experimental.exe`: `B7F365362F545C9D9FC708CDBA3678137F6EBB394A2B967E983B43EC0F06425C` (**NEW FIX1**)
