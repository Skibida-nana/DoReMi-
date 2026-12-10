# ACRA_OFFLINE_AUDIO_CONTRACT.md — Canonical Offline Conversion & Analysis Contract (v1)

**Workstream:** `NRC-13 — ACRA (Audio Conversion & Research Analysis)`
**Status:** `RESEARCH_POC_CONTRACT` (does not alter production D13 deferred UI or active playback ownership)

---

## 1. Architectural Invariants

1. **Zero Playback Interference:** Offline conversion and analysis never open WASAPI output, never create a second playback owner, never apply playback EQ/ReplayGain/Volume/Fade, and never mutate source audio files or user library SQLite `v10`.
2. **One Resource Authority:** Offline jobs consume existing `ResourcePolicyEngine` / `AdpoPolicyEngine` / `IroResourceCoordinator` limits (`concurrency = 1` when playing or on battery/memory pressure; cancellation at bounded frame/chunk boundaries).
3. **Offline File Trust Boundary:** Only authorized local paths validated against traversal, symlink/junction escape (`fs.realpath`), and input==output aliasing. Never expose conversion/analysis over Connect or arbitrary shell strings.
4. **Honest Measurement & Capability Taxonomy:**
   - Lossless PCM parity proves *decoded sample equality*, **not** `HARDWARE_BIT_PERFECT_VERIFIED` or *analog studio master provenance*.
   - Spectral rolloff is reported only as `POTENTIAL_BANDWIDTH_LIMITATION` / `MEASURED`, never "Fake FLAC".
   - Unsupported native encoding directions (`* -> ALAC`, `* -> MP3/AAC/Opus`) must report `UNSUPPORTED_NATIVE_ENCODER` and delegate explicitly to the verified FFmpeg pipeline when requested.

---

## 2. Canonical PCM & Incremental Streaming Contract

- **PCM Block Bounds:** Incremental chunks `<= 65,536` frames per block (no full-file PCM allocation in RAM).
- **Precision Preservation:** Preserve `sample_rate_hz`, `channels`, and `valid_bits_per_sample` (`16`, `24` packed/32-container, `32`, `f32`). No silent resampling, bit-depth reduction, normalization, or dithering.
- **Job Lifecycle States:** `QUEUED | VALIDATING | DECODING | ENCODING | VERIFYING | COMPLETED | CANCELLED | FAILED`.
- **Safe Output Protocol:** Write to `<output>.<jobId>.tmp` → verify container header & decoded PCM parity (when lossless) → atomic rename only if destination does not already exist (unless explicit safe overwrite) → on cancel/fail, delete **only** the current job's `.tmp` file.

---

## 3. Offline Analyzer Result Contract

```json
{
  "contractVersion": "acra-analyzer-v1",
  "fileInfo": {
    "container": "flac | wav | mp4-alac",
    "codec": "string",
    "sampleRateHz": 44100,
    "validBitDepth": 16,
    "channels": 2,
    "totalFrames": 0,
    "durationSec": 0
  },
  "signalMetrics": {
    "samplePeakDbfs": -1.0,
    "samplePeakLinear": 0.89125,
    "truePeakDbtp": -0.95,
    "rmsDbfs": -14.2,
    "crestFactorDb": 13.2,
    "integratedLoudnessLufs": -14.0,
    "shortTermMaxLufs": -12.5,
    "loudnessRangeLu": 4.2,
    "dcOffsetPerChannel": [0.0, 0.0],
    "channelBalanceDb": 0.0
  },
  "diagnostics": {
    "clippedSamples": 0,
    "clippedSegments": 0,
    "silenceDurationSec": 0.0,
    "bandwidthIndicator": "FULL_BAND | POTENTIAL_BANDWIDTH_LIMITATION | NOT_AVAILABLE",
    "decodeErrors": 0,
    "status": "MEASURED | INDICATOR | NOT_AVAILABLE | UNSUPPORTED | DECODE_ERROR"
  },
  "visualData": {
    "waveformBins": [],
    "spectrumBinsDb": [],
    "spectrogram": { "fftSize": 2048, "hopSize": 1024, "frames": 0, "bins": 0, "matrixDb": [] }
  },
  "verificationMetadata": {
    "algorithmVersion": "acra-rust-v1",
    "fftSize": 4096,
    "window": "hann",
    "truePeakOversampling": 4,
    "limitations": []
  }
}
```
