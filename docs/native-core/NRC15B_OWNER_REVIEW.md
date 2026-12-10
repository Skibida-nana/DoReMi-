# NRC-15B — Final Owner Review & Windows Release Decision Gate

**Verdict:** `NRC15B_RC_PHYSICAL_UAT_REQUIRED`  
**Official Architecture:** `RUNTIME_OPTION_B_APPROVED` (`WINDOWS_RUNTIME_ELECTRON`, `RUST_NATIVE_CORE_RETAINED`, `NRC_14M_NOT_REQUIRED`, `CONVERTER_PRODUCTION_INTEGRATION_DEFERRED`, `ANDROID_PAUSED`, `HARDWARE_BIT_PERFECT_NOT_VERIFIED`)  
**Release Candidate:** `qa/packaged/nrc15b-final-rc/win-unpacked/NOT NRC-15B Final Windows RC.exe` (`SHA-256: E7E873B6489D74021EBB3BCAFB26F7AAB48E27AD0DF070E463145384A0651565`)

---

## A. Executive Summary
- **Completed Scope:** Consolidated **NRC-15.7 → NRC-15.12** and **ARO-01 → ARO-15** on the official **Electron + Rust Native Core** Windows architecture:
  1. **Restored Audio Analyzer (`NRC-15.8`)**: Ported pure-Rust `not_audio::acra::spectrum` (`LocalDecoder` streaming + `AtomicBool` cancel + `4096`-pt FFT + `256×128` STFT + Sample/True Peak/LUFS/LRA/Crest/Waveform) into `not-windows/addon.node` (`NAPI-RS AsyncTask`), running inside an **on-demand Electron Utility Process (`nrc15b-analyzer-worker.js`)** with 0 idle process/memory overhead, 15s idle shutdown, ADPO-scaled `16–64 MiB` disk cache, and full FIX5-R2 `AudioSpectrumAnalyzerModal` UI (`Audio Lab` + `Track Details` + `Library` entries). Fixed `Option<f64>` `undefined` vs `null` crash on `integratedLoudnessLufs` / `loudnessRangeLu`.
  2. **Root-Caused & Eliminated NRC-15A Idle Overhead (`ARO-01..03`)**: Profiled the full process tree (`aro01-baseline-breakdown.json`) and proved 100% of NRC-15A's `+28.62 MiB` Private Bytes / `+91.02 MiB` WS idle regression came from `NativeAudioAdapter.initialize()` calling `queryCapabilities` + `listOutputDevices` at launch, eagerly spawning the `NỐT NRC-04 Audio` Utility Process (`27.68 MiB` Private / `89.00 MiB` WS). Fixed `queryCapabilities` to verify `addon.node` in Main without spawning, deferred `listOutputDevices` unless `requestedEngine === 'native'`, and added pressure-aware idle retirement (`45s` normal / `15s` critical) in `NativeAudioService`.
  3. **Library & Lyrics Consolidation (`NRC-15.7`)**: Preserved SQLite `v10`, `TrackMetadataModal` (`MiB`/`KiB` + original path/size), `ArtworkService` bounded LRU (`reclaimThumbCache`), and fixed `LyricsService.resolveTrackLyrics()` / `removeCustomLyrics()` so existing tracks and cleared custom lyrics recover embedded FLAC/ALAC/WAV lyrics non-destructively.
  4. **Connect & ISDE Consolidation (`NRC-15.9`)**: Retained proven Electron Connect (`HostService`, `ClientService`, `SmartConnectionManager`, TLS/SPKI, DPAPI) and unified `--nrc15b` / `--nrc15a` activation for ISDE tail-`moov` (`NRC-12`).
- **Remaining Blockers Before Production:** Physical Owner UAT (DAC Exclusive bit-perfect, physical 4–8 GB laptop/battery/sleep, 60-minute physical soak, two-machine LAN/Remote HTTPS) and running `phase667-fix4-transition-and-warmup.test.ts` + `phase7-m4a-alac.test.ts` on an environment with `FFmpeg 9.1` (`DOREMI_REAL_FFMPEG_DIR`).

---

## B. Product Completeness Matrix
| Feature | NRC-15A | NRC-15B | Evidence | Remaining Gap |
|---|---|---|---|---|
| **Native Audio (FLAC/ALAC/WAV)** | Flagged (`--nrc15a`), eager spawn | Lazy spawn + idle retire (`--nrc15b`/`--nrc15a`) | Packaged E2E + `nrc04-*` PASS | Physical DAC Exclusive UAT |
| **Native DSP & Pure Audio** | Implemented | Preserved (`dsp.rs` 9/9 PASS) | `nrc08-*` + `phase7-audio-dsp` PASS | Physical listening UAT |
| **Audio Analyzer + Spectrogram** | **Missing in Electron** | **Restored (`not-audio::acra::spectrum` + on-demand worker)** | 20-cycle CDP UI E2E + `nrc15b-analyzer-modal.png` + Rust/NAPI PASS | Physical long-track UAT |
| **Library, Metadata, Artwork, Lyrics** | Preserved | Fixed embedded recovery on `removeCustomLyrics` / mtime | `lyrics-service.ts` + E2E `sidecar` PASS | `phase7-m4a-alac` (`BLOCKED_ENV` no FFmpeg) |
| **Electron Connect & ISDE** | Preserved | Preserved + unified `--nrc15b` | `cca-connect-e2e` 12/12 + `nrc12-isde` 2/2 PASS | 2-machine physical LAN/Funnel UAT |
| **Protected UI (Focus Vinyl, Gallery, Mini)** | Preserved | Preserved 100% | `phase710-*` + `11/11` CDP routes `0` crashes | Physical UAT |

---

## C. Performance Root Cause & Matched Scorecard
### Root Cause of NRC-15A Overhead
- **Confirmed:** `NativeAudioAdapter.initialize()` sent `queryCapabilities` + `listOutputDevices` at app startup, forcing `NativeAudioService` to fork `NỐT NRC-04 Audio` (`node.mojom.NodeService`, `27.68 MiB` Private / `89.00 MiB` WS, `26` threads, `343` handles) even when idle.

### Matched Whole-Process-Tree Scorecard
| Metric | Default Baseline (`B0`) | NRC-15A (`B2`, `--nrc15a`) | NRC-15B (`C1`, `--nrc15b`) | Diff vs NRC-15A | Diff vs Default | Comparable? |
|---|---:|---:|---:|---|---|---|
| **Idle Process Count** | `4` | `5` | **`4`** (`0` NodeService) | `-1` | `0` | Yes (`Win32_Process`) |
| **Idle Private Bytes** | `281.32–283.55 MiB` | `304.55–309.94 MiB` | **`278.27–285.47 MiB`** | **`-19.08 to -31.67 MiB`** | **`~0%` (`-3.05 MiB` E2E)** | Yes |
| **Idle Working Set** | `403.63–408.23 MiB` | `489.52–496.91 MiB` | **`401.67–407.63 MiB`** | **`-81.89 to -95.24 MiB`** | **`~0%` (`-4.22 MiB` E2E)** | Yes |
| **Cold TTI** | `321 ms` | `332 ms` | **`310 ms`** | **`-22 ms (-6.6%)`** | **`-11 ms (-3.4%)`** | Yes (CDP) |
| **Analyzer Unopened Overhead** | N/A | N/A | **`0` proc / `0 MiB`** | `0` | `0` | Yes |
| **Analyzer Active Peak** | N/A | N/A | `382.21 MiB` (5 procs) | — | — | Measured (`e2e-and-benchmark.mjs`) |
| **Playback / Host / 8 GB Physical** | `NOT_MEASURED` | `NOT_MEASURED` | `NOT_MEASURED` | — | — | Requires Physical UAT |

---

## D. ARO-01 → ARO-15 Optimization Scorecard
| ID | Confirmed Bottleneck | Actual Change | Before | After | Workload | Tradeoff | Status |
|---|---|---|---|---|---|---|---|
| **ARO-01** | Unattributed NRC-15A RAM | Per-process `Win32_Process` profiler (`profile-process-tree.mjs`) | Unmeasured | Identified `27.68 MiB` Utility Process | Idle | None | **OPTIMIZED** |
| **ARO-02** | Eager `queryCapabilities` + `listOutputDevices` spawn | Static `addon.node` check in Main; defer `listOutputDevices` | `5` procs / `304.55 MiB` | `4` procs / `278.27–285.47 MiB` | Idle / Cold TTI | +~50ms first native play | **OPTIMIZED** |
| **ARO-03** | Native Worker never retired when stopped | Pressure-aware idle retire (`45s` normal / `15s` critical) | Resident forever | Auto-retires cleanly | Post-stop idle | Respawn on next native play | **OPTIMIZED** |
| **ARO-04** | Dual-engine overlap risk | Audited `AudioDspGraph` lazy `AudioContext` + single ownership | Already lazy | Preserved | Idle / Playback | None | **ALREADY_OPTIMAL** |
| **ARO-05** | Memory reclamation | `IroResourceCoordinator` + `reclaimThumbCache` + `reclaimBufferOnPressure` | Active | + Analyzer cache scaling (`16/64 MiB`) | Pressure | None | **OPTIMIZED** |
| **ARO-06** | Buffer reuse | Rust `LocalDecoder` scratch reuse + `spectrum.rs` fixed ring | Bounded | Preserved | Decode / Analysis | None | **ALREADY_OPTIMAL** |
| **ARO-07** | IPC payload / polling | `NRC-09` bounded query API (`99.95%` reduction at 50k); `120ms` active-only progress | Bounded | Preserved | Library / Analyzer | `library-store` full load kept for Queue scope | **ALREADY_OPTIMAL** |
| **ARO-08** | Renderer rerenders | `NativeAudioAdapter.cachedSnapshot` + `subscribeCore` | Optimized | Preserved | Playback UI | None | **ALREADY_OPTIMAL** |
| **ARO-09** | GPU / Glass (`129 MiB` gpu-proc) | `animation-policy.ts` suspends blur/diffuse when hidden/pressure | Active | Preserved (Visual UI protected) | Glass / Hidden | Kept full Glass in foreground | **ALREADY_OPTIMAL** |
| **ARO-10** | Artwork cache | `ArtworkService` 4 MiB LRU + IRO pressure budget | Active | Preserved | Library browse | None | **ALREADY_OPTIMAL** |
| **ARO-11** | Analyzer resident cost | On-demand `nrc15b-analyzer-worker.js` + `15s` idle kill + ADPO `16/64 MiB` cache | Missing | `0` idle cost; `AtomicBool` cancel | Analyzer | ~100ms spawn on first open | **OPTIMIZED** |
| **ARO-12** | Background CPU | Main Visibility Authority + `data-app-hidden` pauses `rAF`/vinyl | Active | Preserved | Minimized | None | **ALREADY_OPTIMAL** |
| **ARO-13** | Host OFF / Standby / Active | `HostService` verified `0` listeners/timers when `STOPPED` | Clean | Preserved | Connect | None | **ALREADY_OPTIMAL** |
| **ARO-14** | Low-end 4–8 GB adaptation | ADPO `conservative` mode (`<=8.5 GiB` / battery / hidden) | Automated pass | + Analyzer `16 MiB` cap | Low-end policy | Physical 8 GB UAT pending | **NEEDS_PHYSICAL_TEST** |
| **ARO-15** | Regression gate | Matched `B0`/`B2`/`C1` scorecard + `e2e-and-benchmark.mjs` | Missing | Established | CI / Release | None | **OPTIMIZED** |

---

## E. Regression, Security, Audio Fidelity & Artifact Verification
| Suite | PASS | FAIL | SKIP / Ignored | Duration | Notes |
|---|---:|---:|---:|---:|---|
| `npm run lint` (`tsc --noEmit`) | 1 | 0 | 0 | <1s | Clean |
| `npm run build` + `verify:build` | 1 | 0 | 0 | <1s | Clean |
| `npm run docs:sync -- --check` + `codecs:verify` + `smoke:electron` | 3 | 0 | 0 | <2s | Clean |
| Native Rust (`cargo fmt --check` & `cargo test --offline --locked`) | 32 | 0 | 3 ignored | 2.9s | Added `acra::spectrum` test |
| Electron Non-FFmpeg Suite (`100` files) | **366** | **0** | **7** | **22.05s** | `phase667-fix4-transition-and-warmup` (`BLOCKED_ENV`: no `ffmpeg.exe`) |
| Packaged NRC-15B CDP E2E (`e2e-and-benchmark.mjs`) | **100%** | **0** | **0** | **16s** | `11/11` routes, `20/20` Analyzer cycles, `0` crashes, `0` residual |

- **Artifact Hashes (`NRC-15B`):**
  - `qa/packaged/nrc15b-final-rc/win-unpacked/NOT NRC-15B Final Windows RC.exe`: `E7E873B6489D74021EBB3BCAFB26F7AAB48E27AD0DF070E463145384A0651565`
  - `qa/packaged/nrc15b-final-rc/win-unpacked/resources/nrc04/addon.node`: `19457C867FCD2C2DE1D0763F6C81AFA93CF6EF61D11247454E9A336A548BC83D`
- **Protected Hashes Verified Unchanged:**
  - FIX5-R2: `31877E145A31FBCFE84CE3568621F4D9056F1C51EDE9EBB4A57992EC28946BE8`
  - CCA: `7A31E2BFEFD80D28A80FF153D005E59FD8A3F88C3F567A7ECAD5A4ACFFA68F05`
  - NRC-15A: `7B898FF2A53CDF0E228D4B21D90F3DB47E00458BD4667D2ECBF52F1FC6425654`
- **Android Handoff Note:** Portable Rust crates (`not-core`, `not-audio` including `acra::spectrum`), Connect protocol, and shared TypeScript contracts remain cleanly decoupled from Windows-only modules (`not-windows` WASAPI/NAPI, Electron `utilityProcess`, `powerMonitor`). Android remains `PAUSED`.

---

## F. Final Production Recommendation
- **Recommended Candidate:** `NOT NRC-15B Final Windows RC.exe --nrc15b` (retaining Existing Engine automatic fallback for unsupported codecs/devices and safe rollback to Windows Stable `v1.0.0`).
- **Next Gate:** Owner executes [`NRC15B_PHYSICAL_UAT_GUIDE.md`](./NRC15B_PHYSICAL_UAT_GUIDE.md) on physical DAC, 4–8 GB laptop, and two-machine LAN/Remote HTTPS, and re-runs `phase667-fix4-transition-and-warmup.test.ts` with `DOREMI_REAL_FFMPEG_DIR` set before approving production release.
