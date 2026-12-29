# NỐT 2.0 — M05–M06 Two-Agent Independent Review Report (R20)

## 1. Codex CLI Independent Technical Review (`codex-cli 0.172.0`)
### Round 1 Findings & Resolutions
- **Windows (`qa/logs/codex-m05-m06-windows-review.md`, initial FAIL):**
  1. *Blocker:* `tauri-lossless-api.ts:1080` read `frame.seq` instead of `frame.sequence` (`TS2339` in `tauri-m04/tsconfig.json`). **Fixed** + added `version: 1, generation`.
  2. *High:* `native-audio-adapter.ts` updated `visualizationFrame` without refreshing `cachedSnapshot`. **Fixed** (`this.cachedSnapshot = this.buildSnapshot()`).
  3. *High:* `HybridWaveformSeekBar.tsx` didn't guard `cancelled` before WebAudio fallback. **Fixed**.
  4. *Medium:* `waveform-seek.ts` `finally` ran before `inflightWebAudioWaveforms.set()` on sync exits. **Fixed** (`queueMicrotask`).
  5. *Medium:* `adaptive-artwork.ts` used `avgRgb` saturation (misclassifying complementary red+cyan). **Fixed** (`meanPixelSaturation`).
  6. *Medium:* `NveSpectrumCanvas.tsx` left residual frame when disabled/PureAudio/reducedMotion. **Fixed** (immediate clear).
- **Android (`qa/logs/codex-m05-m06-android-review.md`, initial FAIL):**
  1. *P1:* `connectManualReconnect` & 403/401 catch lacked `sessionEpoch` checks. **Fixed**.
  2. *P1:* `NotDspAudioProcessor.kt` emitted log bands while `audio-telemetry.ts` expected linear `0..24 kHz` bins (double-warping). **Fixed** (linear bins + `[-66..-6 dBFS]` contrast).
  3. *P1:* `MiniPlayer.tsx` used `onPointerDownCapture` blocking `HybridWaveformSeekBar`. **Fixed** (bubble-phase `onPointerDown`).
  4. *P2:* Portrait lyrics overlay overlapped seek arc. **Fixed** (`lyricsTopPx = arcLowestY + 14`).
  5. *P2:* `MainActivity.kt` `lastNotifiedNetworkOnline` suppressed online-to-online handoff. **Fixed** (`lastNotifiedNetworkSignature`).
  6. *P2:* `adaptive-artwork.ts` `avgRgb` complementary color bug. **Fixed** (`meanPixelSaturation`).

### Round 2 Verification (`qa/logs/codex-m05-m06-*-review-r2.md`)
- **Windows Round 2:** **PASS (6/6 checks verified, 0 P0/P1 remaining)**.
- **Android Round 2:** Checks 2–6 **PASS**; caught 2 subtle P1s in `android-api-shim.ts` (`403/401` catch incrementing `sessionEpoch` and discarding `lastErrorCode`, and `ensureConnectSessionLoaded()` lacking `loadEpoch` guard). **Both fixed immediately and verified with 26/26 Android tests PASS**.

## 2. Anti UI/UX, Heritage & Motion Review
- Confirmed Windows Stable `v1.2.0` & `M04-R20` visual baseline preserved 100%.
- Confirmed Android Focus Vinyl disc size locked (`828×828` @ `393×873` scale), Static Waveform has zero animation, Android Home shows music in first viewport, and Liquid Glass contrast remains WCAG-compliant.
