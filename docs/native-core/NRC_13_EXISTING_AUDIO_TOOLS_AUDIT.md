# NRC_13_EXISTING_AUDIO_TOOLS_AUDIT.md — Inventory of Existing Converter & Analyzer Capabilities

**Workstream:** `NRC-13 — ACRA`
**Recovered Phase 7 Decision (`D13`):** Advanced Converter/Analyzer UI is **DEFERRED** (`docs/phase-7/DOREMI_PRODUCT_DECISION_CONTRACT.md`); isolated backend services and tests are preserved.

---

## 1. Existing Audio Converter Inventory

| Component | Source File | Status | Capabilities & Notes |
| :--- | :--- | :--- | :--- |
| **CodecManager** | [`src/main/services/codec/codec-manager.ts`](file:///g:/Source%20code%20DoReMi/src/main/services/codec/codec-manager.ts) | `IMPLEMENTED` | Lazy discovery, SHA-256 trust policy, PE x64/x86 architecture check, DLL allowlist (`SUPPORTING_DLL_ALLOWLIST`), foobar2000 Free Encoder Pack (`2026-03-13`) discovery |
| **AudioProcessingService** | [`src/main/services/codec/audio-processing-service.ts`](file:///g:/Source%20code%20DoReMi/src/main/services/codec/audio-processing-service.ts) | `IMPLEMENTED` | Batch queue (`MAX_RETAINED_JOBS = 200`), `shell: false` spawn, `fs.realpath` canonical path protection, output collision reservation lock, `.tmp` atomic finalization, `verifyAudioContainerHeader`, `verified-full` PCM comparison, startup (`15s`) & inactivity (`120s`) stall watchdog |
| **ResourcePolicyManager** | [`src/main/services/codec/resource-policy.ts`](file:///g:/Source%20code%20DoReMi/src/main/services/codec/resource-policy.ts) | `IMPLEMENTED` | `Power Saving` default (`concurrency = 1`), playback priority throttling |
| **FfmpegCapabilityDetector** | [`src/main/services/codec/ffmpeg-capabilities.ts`](file:///g:/Source%20code%20DoReMi/src/main/services/codec/ffmpeg-capabilities.ts) | `IMPLEMENTED` | Cached trust-gated capability probing |
| **Optional CLI Encoders (`qaac`, `fhgaacenc`, `refalac`, `mpcenc`)** | `tests/*` (`11` skipped when binaries absent) | `PARTIAL / OPTIONAL` | Adapters & tests implemented; optional binaries are not bundled in `resources/codecs/` (`manifest.json` only) |
| **Converter Production UI** | — | `DEFERRED (D13)` | Intentionally absent from Sidebar/Settings to keep NỐT minimal |

---

## 2. Existing Audio Analyzer Inventory

| Component | Source File | Scope | Capabilities & Notes |
| :--- | :--- | :--- | :--- |
| **AudioAnalyzerService** | [`src/main/services/codec/audio-analyzer.ts`](file:///g:/Source%20code%20DoReMi/src/main/services/codec/audio-analyzer.ts) | Offline Metadata (`ffprobe`) | Honest `lossless-codec` vs `verified-lossless` taxonomy; distinguishes WavPack lossless/hybrid/lossy; separates ReplayGain, RFC 7845 `R128_TRACK_GAIN`, Integrated LUFS tags; never fakes missing bitDepth/sampleRate/channels |
| **AudioLabPage & FrequencyResponseGraph** | [`src/renderer/src/pages/AudioLabPage.tsx`](file:///g:/Source%20code%20DoReMi/src/renderer/src/pages/AudioLabPage.tsx), [`FrequencyResponseGraph.tsx`](file:///g:/Source%20code%20DoReMi/src/renderer/src/components/FrequencyResponseGraph.tsx) | Real-Time Playback | EQ response curve + live 32-bin post-DSP spectrum during playback (ADPO pauses RAF when hidden) |
| **Whole-File Signal Analyzer** (Sample/True Peak, RMS, BS.1770 Loudness, Clipping, DC Offset, Offline Spectrogram) | — | Offline PCM Signal | **MISSING prior to NRC-13** — addressed by the ACRA Native Rust Analyzer PoC |
| **Standalone Analyzer UI** | — | `DEFERRED (D13)` | No dedicated Analyzer page in production |
