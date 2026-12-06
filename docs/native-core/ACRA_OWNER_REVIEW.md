# ACRA (NRC-13) — Final Product Owner Review Report

**Workstream:** **NRC-13 — ACRA (Audio Conversion & Research Analysis)**
**Branch / Base:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)
**Execution Mode:** Autonomous Antigravity × Codex Collaboration (Codex hit usage limit at `2026-12-05T19:28:18Z`; Antigravity completed `ACRA-NATIVE-POC` cleanly without fabricating execution)
**Verdict:** **`NRC_13_RESEARCH_COMPLETE_POC_VERIFIED`** · **`ACRA_READY_FOR_OWNER_PRODUCT_DECISION`** · `NRC_14_NOT_STARTED` · `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_12_PHYSICAL_UAT_PENDING` · `D13_PRESERVED`

---

## A. Executive Summary

- **Research & Inventory:** Audited existing Phase 03A/03B/4.5 converter & analyzer backends (`CodecManager`, `AudioProcessingService`, `AudioAnalyzerService`, `ResourcePolicyManager`), recovered Phase 7 `D13` (`Defer advanced Converter/Analyzer UI`), and preserved `D13` with zero production UI/sidebar changes.
- **Working Native Rust PoCs (`not-audio::acra` + `acra_poc.exe`):**
  1. **Converter PoC:** Incremental WAV RIFF writer + pure-Rust FLAC encoder (`fLaC` + `STREAMINFO` MD5 + `CRC-8`/`CRC-16` + `CONSTANT`/`FIXED-1`/`VERBATIM` bit-exact fallback) with `.tmp` atomic finalization, `AtomicBool` cancellation cleanup, and decoded-PCM MD5 self-verification (`pcmVerified: true`).
  2. **Analyzer PoC:** Incremental Sample Peak, 4x polyphase FIR True Peak (BS.1770-4 Annex 2), RMS, Crest Factor, DC Offset, Channel Balance, ITU-R BS.1770 K-weighted Integrated Loudness / Short-term Max / LRA, Clipping & flat-top segment detection, bounded Waveform (`<= 256` bins), Radix-2 Hann FFT Spectrum (`4096`-pt), and bounded STFT Spectrogram (`<= 128 × 64`).
- **Key Engineering Finding:** Native Rust beats FFmpeg 9.1 on cold-start speed for 16/44.1 WAV→FLAC (`34.06 ms` vs `233.07 ms`) with zero external binary, **but** FFmpeg 9.1 achieves much tighter FLAC compression (`172.7 KB` vs `1.48 MB` on 16/44.1 sine) and supports ALAC/MP3/AAC/Opus. **Option C (Hybrid)** is selected.

---

## B. Agent Coordination

| Agent | Actual Contribution | Handoff | Evidence |
| :--- | :--- | :--- | :--- |
| **Codex** (`ACRA-NATIVE-POC`) | Audited `not-audio`, `symphonia-core::checksum::Md5`, and `native/target/nrc03-fixtures/`; hit quota limit at `19:28:18Z` before file writes | Automatic checkpoint & ownership release to Antigravity | `qa/logs/acra/codex-acra-prompt.txt`, `.ai-context/ACRA_TASK_STATE.json` |
| **Antigravity** (`Primary Orchestrator`) | Published `ACRA_OFFLINE_AUDIO_CONTRACT.md`; completed `not-audio::acra` (`converter.rs`, `analyzer.rs`, `acra_poc.rs`, `tests/acra.rs`), `acra-iro-scheduler.ts`, FFmpeg 9.1 benchmark, all research docs, full regression, and Owner Review | Consolidated Gate | `34/34` Rust tests, `365/376` Node, `365/376` Electron, `9/9` SHA-256 preserved |

---

## C. Existing Tools Audit

Full inventory in [`NRC_13_EXISTING_AUDIO_TOOLS_AUDIT.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_13_EXISTING_AUDIO_TOOLS_AUDIT.md):
- **Implemented before NRC-13:** `CodecManager` (PE/SHA-256 trust policy), `AudioProcessingService` (FFmpeg/CLI queue, `fs.realpath`, `.tmp`, `verified-full`), `AudioAnalyzerService` (`ffprobe` metadata/ReplayGain), `AudioLabPage` (live playback EQ + 32-bin spectrum).
- **Missing before NRC-13:** Zero-dependency native Rust `WAV ↔ FLAC` converter and whole-file offline PCM Signal Analyzer (Peak, True Peak, LUFS, Clipping, DC, STFT Spectrogram).

---

## D. Codec Capability

Full matrix in [`NRC_13_CODEC_CAPABILITY_MATRIX.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_13_CODEC_CAPABILITY_MATRIX.md):

| Codec | Decode (Rust) | Encode (Native PoC) | Encode (FFmpeg/CLI) | Metadata | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **WAV** | Yes | Yes (16/24/32/f32) | Yes | Limited | Native + FFmpeg |
| **FLAC** | Yes | Yes (16/24/32 int, bit-exact) | Yes (`ffmpeg` / `flac.exe`) | Vorbis + `PICTURE` | Hybrid (Native zero-dep / FFmpeg high compression) |
| **ALAC** | Yes | **No** (`UNSUPPORTED_NATIVE_ENCODER`) | Yes (`ffmpeg` / `refalac`) | MP4 `ilst` | FFmpeg / `refalac` |
| **MP3 / AAC / Opus** | WebAudio playback | **No** (`UNSUPPORTED_NATIVE_ENCODER`) | Yes (`ffmpeg` / CLI) | ID3v2 / MP4 / Vorbis | FFmpeg / external CLI |

---

## E. Converter Architecture

- **Selected: Option C (Hybrid Conversion Engine)** — Native Rust (`not-audio::acra`) for zero-dependency `WAV ↔ FLAC` and `ALAC → WAV/FLAC` PCM extraction; existing `AudioProcessingService` (FFmpeg / trusted CLI) for `* → ALAC`, lossy formats, and full metadata/artwork remapping, governed by one contract and one IRO/ADPO resource authority.

---

## F. Converter Fidelity (`tests/acra.rs` + `native-acra-benchmark.json`)

| Conversion | Input PCM | Output PCM | Sample Parity | Metadata | Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `WAV 16/44.1 → FLAC → WAV` | `16-bit / 44.1 kHz` | `16-bit / 44.1 kHz` | **100% byte-identical** (`pcmVerified: true`) | N/A (PoC raw PCM) | **PASS** |
| `WAV 24/96 → FLAC → WAV` | `24-bit / 96 kHz` | `24-bit / 96 kHz` | **100% byte-identical** (`pcmVerified: true`) | N/A (PoC raw PCM) | **PASS** |
| `WAV → ALAC` (Native PoC) | Any | Rejected | Honest `UNSUPPORTED_NATIVE_ENCODER` | — | **PASS** |
| Cancelled `WAV → FLAC` | `16-bit / 44.1 kHz` | None (`.tmp` cleaned) | Destination untouched | — | **PASS** |

---

## G. Converter & Analyzer Performance (`qa/logs/acra/native-vs-ffmpeg-benchmark.json`)

| Workload (10s Stereo Sine) | FFmpeg 9.1 (`-compression_level 5`) | Native Rust (`acra_poc.exe`) | Output Size (FFmpeg vs Native) | Decision |
| :--- | :--- | :--- | :--- | :--- |
| **16-bit / 44.1 kHz WAV → FLAC** | `233.07 ms` | **`34.06 ms`** (`pcmVerified: true`) | `172,724 B` vs `1,482,255 B` | Hybrid (Native speed vs FFmpeg ratio) |
| **24-bit / 96 kHz WAV → FLAC** | `45.94 ms` | `58.08 ms` (`pcmVerified: true`) | `1,249,428 B` vs `5,762,501 B` | FFmpeg preferred for Hi-Res size |
| **16-bit / 44.1 kHz Analyze** | `68.31 ms` (`ebur128`) | **`54.84 ms`** (full metrics + FFT + STFT) | Bounded JSON | Native Rust |
| **24-bit / 96 kHz Analyze** | `57.50 ms` (`ebur128`) | `98.88 ms` (full metrics + FFT + STFT) | Bounded JSON | Native Rust |

---

## H–I. Analyzer Capability & Reference Accuracy

Full details in [`NRC_13_ANALYZER_ALGORITHM_REPORT.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_13_ANALYZER_ALGORITHM_REPORT.md):

| Metric | Implemented | Algorithm | Reference (`FFmpeg ebur128` / Math) | Accuracy | Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Sample Peak** | Yes | Exact normalized `max \|x\|` | `-6.0206 dBFS` (0.5 sine) | `-6.0211 / -6.0206 dBFS` (`< 0.001 dB`) | Digital samples only |
| **True Peak** | Yes | 4x polyphase FIR (BS.1770-4 Annex 2) | FFmpeg `-6.0 dBTP` | `-5.9964 / -6.0153 dBTP` (`< 0.016 dB`) | 4x oversampling bound |
| **Integrated Loudness** | Yes | BS.1770 K-weight + `-70/-10` gating | FFmpeg `-6.0 LUFS` | `-6.0585 / -6.0529 LUFS` (`< 0.06 LU`) | Short clips `< 400ms` return `null` |
| **RMS / Crest / DC / Balance** | Yes | Block accumulation | Exact `0.05` DC fixture | `< 0.002` linear | None |
| **Clipping & Segments** | Yes | `\|x\| >= 1 - 1/32768 - 1e-7` (`>=3` flat) | Clipped fixture (`10` samples) | `>= 10` samples, `>= 1` seg | Saturation != audible distortion |
| **Waveform / FFT / Spectrogram** | Yes | `<=256` bins / `4096` Hann / `128×64` STFT | `1000 Hz` sine peak bin | `< 25 Hz` (`bin ~85`) | Bounded resolution |

---

## J. Scientific Limitations

- File extension / lossless codec does **not** prove studio-master provenance; spectral rolloff (`POTENTIAL_BANDWIDTH_LIMITATION`) never implies "Fake FLAC".
- Loudness (`LUFS`) does **not** measure subjective sound quality.
- Offline PCM parity does **not** verify hardware DAC bit-perfect output (`HARDWARE_BIT_PERFECT_NOT_VERIFIED`).

---

## K. Resource Integration (`IRO` & `ADPO`)

- Verified via [`qa/experiments/nrc13-acra/acra-iro-scheduler.ts`](file:///g:/Source%20code%20DoReMi/qa/experiments/nrc13-acra/acra-iro-scheduler.ts) and [`tests/nrc13-acra-integration.test.ts`](file:///g:/Source%20code%20DoReMi/tests/nrc13-acra-integration.test.ts) (`2/2 PASS`): reuses `IroResourceCoordinator` (single authority; Tier 3 user jobs vs Tier 4 speculative deferred under battery-saver/remote playback). Zero background daemons when unused.

---

## L. Security & Licensing

- **Trust Boundary:** `validateAcraOfflinePaths` enforces `fs.realpath` root containment, rejects remote URLs (`https:`, `lossless-media:`), and forbids input==output aliasing.
- **Licensing ([`NRC_13_LICENSE_REVIEW.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_13_LICENSE_REVIEW.md)):** Zero new Cargo crates added; `symphonia` (`MPL-2.0`) preserved; `fhgaacenc.exe`/`qaac` remain unbundled external user-supplied tools.

---

## M–N. Product Integration Concepts & Scope Recommendation

See [`NRC_13_UI_INTEGRATION_PROPOSAL.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_13_UI_INTEGRATION_PROPOSAL.md):
- **Recommendation (Owner Decision Required):** Keep **Converter deferred (`D13`)** in production UI, and optionally consider **Analyzer Option A (On-Demand Track Context Menu Signal Sheet)** in a future release after `NRC-12` physical UAT completes.

---

## O. Full Regression After Final Edit

| Suite | PASS | FAIL | SKIP | Notes |
| :--- | ---: | ---: | ---: | :--- |
| Rust (`fmt`, `clippy -D warnings`, `cargo test --include-ignored`) | **34** | **0** | **0** | Includes `2` new `tests/acra.rs` |
| `npm run lint` + `build` + `docs:sync -- --check` + `codecs:verify` | **PASS** | **0** | **0** | Clean |
| `smoke-electron.mjs` (`NOT NRC-12 ISDE Experimental.exe`) | **PASS** | **0** | **0** | `packaged=true, electron=45.4.1` |
| `npm test` (Node, FFmpeg 9.1, concurrency=4) | **365** | **0** | **11** | `376` total (+2 `tests/nrc13-acra-integration.test.ts`) |
| `npm run test:electron` (Electron, FFmpeg 9.1) | **365** | **0** | **11** | `376` total |
| Electron DB + NRC-09 (`nrc09-library-query`, `library-service`, `database`) | **7** | **0** | **0** | `50k` IPC reduction `99.95%` |

---

## P. Artifacts & Identity (All 9 Protected Binaries Preserved)

- `native\target\release\examples\acra_poc.exe` (`SHA-256: FBB51885C7B327B69F42658224D18BA7BC27285447B85D6F00C034055CDC11F8`) — isolated PoC CLI (`convert`, `analyze`, `bench`).
- All 9 prior binaries (`release/v1.0.0/*`, `nrc04`, `nrc07`, `nrc09`, `nrc09-uat-fix1`, `nrc11`, `nrc12`) verified bit-for-bit unchanged.

---

## Q–R. Remaining Blockers & Compact PoC UAT

- **Open Blockers:** `NRC_12_PHYSICAL_UAT_PENDING`, `HARDWARE_BIT_PERFECT_NOT_VERIFIED`, `PHYSICAL_8GB_BENCHMARK_PENDING`, Product Owner `D13` scope decision.
- **PoC UAT Checklist:** [`docs/native-core/NRC_13_POC_TEST_GUIDE.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_13_POC_TEST_GUIDE.md) (`12` focused checks).

---

## S. NRC-14 Proposal (Research Only — NOT Started)

- **Proposed Scope:** *Electron vs Tauri Feasibility Study & Cross-Platform Audio Core Boundary* — benchmark Electron 45 + Utility Process vs an isolated Tauri v2 shell PoC on idle RAM, cold start, WASAPI/MediaSession integration, Glass UI transparency, and `not-audio` / `not-core` trait portability before any runtime migration decision. **Not started in NRC-13.**
