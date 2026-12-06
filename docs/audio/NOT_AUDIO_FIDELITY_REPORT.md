# NỐT Windows v1.0.0 — Audio Fidelity & Signal Chain Audit Report

**Audit Date:** 2026-12-03  
**Target Version:** NỐT Windows v1.0.0 (`NOT-WINDOWS-STABLE-FINALIZATION`)  
**Audit Method:** Source-code inspection across Main/Renderer/Shared audio modules + deterministic bit-exact PCM SHA-256, HTTP 206 byte-range, DSP unity-gain, and Remote HTTPS transport tests. NRC-01 reran these suites with Electron 45.4.1 and FFmpeg 9.1 (`tests/audio-fidelity-audit.test.ts`, `tests/phase63-remote-playback-e2e.test.ts`).

---

## 1. Executive Verdict

| Layer | Verdict | Details |
| :--- | :--- | :--- |
| **Local File & Protocol Transport (`lossless-media://`)** | **VERIFIED (Bit-Exact)** | Byte-for-byte SHA-256 parity and HTTP `206 Partial Content` range reassembly verified across WAV `16-bit/44.1 kHz`, `24-bit/96 kHz`, and `24-bit/192 kHz`. Zero lossy transcoding. |
| **FLAC Stream Sanitizer (`flac-stream-sanitizer.ts`)** | **VERIFIED (Frame-Exact)** | Clean FLAC files pass through untouched (`normalized: false`). Files with prepended ID3v2 headers or oversized picture blocks strip only metadata headers while passing raw audio frames straight from disk; decoded PCM SHA-256 matches source 100% (`16/44.1`, `24/96`). |
| **ALAC WASM Decoder (`alac-decoder.ts`)** | **VERIFIED (PCM Bit-Exact)** | `@mgz-dev/alac` WASM decodes M4A/ALAC to seekable virtual `audio/wav` (`X-DoReMi-Decoder: alac-wasm-pcm`) with 100% PCM SHA-256 parity across `16/44.1`, `24/48`, and `24/96`. |
| **Renderer DSP Graph (`audio-dsp.ts`)** | **VERIFIED (Unity Bypass)** | When EQ/Audio Lab is disabled, audio routes solely through `bypassBranchGain = 1.0` (`graphicBranchGain = 0.0`, `parametricBranchGain = 0.0`, `preamp = 1.0`, `0` active BiquadFilters in signal path). ReplayGain is applied at most once on `replayGainNode` with `preventClipping` peak protection. |
| **LAN / Remote HTTPS Transport (`connect-client.ts`, `audio-streaming-service.ts`)** | **VERIFIED (Original-Byte)** | Streams original lossless bytes/ranges without lossy MP3/AAC transcoding, guarded by `X-DoReMi-Source-Revision` validation. |
| **Windows Hardware Output (`AudioContext.destination` → Windows Audio Stack)** | **`BIT_PERFECT_NOT_VERIFIED` (`EXISTING_AUDIO_OUTPUT_LIMITATION`)** | **Honest Limitation:** Chromium `AudioContext` operates in **Windows Audio Shared Mode** (typically `48000 Hz` mixer rate). Sources at `44.1 kHz`, `96 kHz`, or `192 kHz` are resampled by Chromium/Windows mixer when differing from the shared-mode device rate. NỐT v1.0.0 does **not** use WASAPI Exclusive, ASIO, or kernel bypass, and therefore **does not claim hardware Bit-Perfect output**. |

---

## 2. Historical Regression Check (Phases 1–7)

Product Owner asked whether audio quality degraded across development phases (including NỐT Immersive Editorial UI rebuild, Connect LAN/Remote streaming, and performance optimizations).

- **Conclusion:** The audited transport, decoder and unity-gain fixtures preserve their respective reference results. Hardware output remains unverified.
- **Evidence:**
  - `audio-engine.ts`, `audio-dsp.ts`, `audio-stream-handler.ts`, `flac-stream-sanitizer.ts`, and `alac-decoder.ts` remained isolated from UI/theme/layout refactors.
  - No hidden compressor, limiter, normalizer, or lossy transcoding stage was added to playback.
  - `AudioDspGraph` initializes lazily and keeps `bypassBranchGain = 1.0` (`0.000 dB`) whenever EQ is off.

---

## 3. End-to-End Signal Path

### Local Playback
`Disk File` → `audio-stream-handler.ts` (`lossless-media://track/<uuid>`, HTTP `200`/`206`)
- **WAV / MP3 / AAC / OGG / Opus:** Direct disk byte-range streaming (`fs.createReadStream`).
- **FLAC:** `flac-stream-sanitizer.ts` (passthrough if clean; metadata-only virtual header if ID3v2/oversized `PICTURE` present; audio frames streamed verbatim from disk).
- **ALAC (`.m4a`):** `alac-decoder.ts` (`@mgz-dev/alac` WASM → virtual `audio/wav` PCM stream).

→ `HTMLAudioElement` (`crossOrigin="anonymous"`)
→ `Chromium MediaElementAudioSourceNode`
→ `AudioDspGraph` (`source -> replayGain -> preamp -> { bypassBranch (1.0) | graphicFilters (0.0) | parametricFilters (0.0) } -> fadeGain -> userVolume -> muteGain -> [analyser] -> ctx.destination`)
→ `Chromium AudioContext.destination`
→ `Windows Audio Engine (Shared Mode WASAPI)` → Audio Device.

### LAN / Remote HTTPS Playback
`Host Disk File` → `audio-streaming-service.ts` (original bytes + `X-DoReMi-Source-Revision`) → HTTPS/HTTP Range → `connect-client.ts` / `lossless-media://remote-track/...` → same Renderer `HTMLAudioElement` + `AudioDspGraph` chain.

---

## 4. Objective Verification Results (2026-12-03)

Executed via `node scripts/run-tests-electron.mjs tests/audio-fidelity-audit.test.ts tests/phase63-remote-playback-e2e.test.ts` with FFmpeg `9.1`:

1. **Local WAV Byte & Range Parity:** `PASS` — `16-bit/44.1 kHz`, `24-bit/96 kHz`, and `24-bit/192 kHz` full `200` and split `206` range reads matched source SHA-256 100%.
2. **FLAC Sanitizer PCM Parity:** `PASS` — Clean FLAC verified `normalized: false`; ID3v2-prepended FLAC verified `normalized: true`, decoded PCM SHA-256 matched source 100% at `16/44.1` and `24/96`.
3. **ALAC WASM PCM Parity:** `PASS` — `16/44.1`, `24/48`, and `24/96` decoded PCM matched source SHA-256 100%.
4. **DSP Bypass Unity Gain & Single ReplayGain:** `PASS` — Verified `activeBranch === 'bypass'`, `bypassBranch = 1.0`, `graphicBranch = 0.0`, `parametricBranch = 0.0`, `preamp = 1.0`, `fadeGain = 1.0`, `userVolume = 1.0`, `muteGain = 1.0`, and `ReplayGain` applied once with `preventClipping` (`peak <= 1.0`).
5. **Remote HTTPS Original-Byte Transport:** `PASS` — `tests/phase63-remote-playback-e2e.test.ts` passed (`6415 ms`).

---

## 5. Honest Disclosure & Future Audio Architecture Backlog

- **Current Limitation (`EXISTING_AUDIO_OUTPUT_LIMITATION`):** Windows Chromium `AudioContext` cannot bypass the Windows Shared-Mode mixer. Setting Windows Sound Control Panel to match the primary library sample rate (e.g. `44.1 kHz` or `48 kHz`) minimizes OS resampling, but true hardware Bit-Perfect playback requires a native WASAPI Exclusive / ASIO audio backend (logged in Future Backlog, outside v1.0.0 Feature Freeze).
