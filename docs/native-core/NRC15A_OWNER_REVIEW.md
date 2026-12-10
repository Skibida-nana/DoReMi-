# NRC-15A — Final Owner Review (Native Core Consolidation & Adaptive Performance)

**Verdict:** `NRC15A_COMPLETE_PHYSICAL_UAT_REQUIRED`  
**Official Approved Runtime:** `RUNTIME_OPTION_B_APPROVED` (`WINDOWS_RUNTIME_ELECTRON`, `RUST_NATIVE_CORE_RETAINED`, `NRC_14M_NOT_REQUIRED`, `NRC_15B_NOT_STARTED`, `ANDROID_PAUSED`)

---

## A. Executive Summary
- **Scope Completed:** Consolidated **NRC-15.1 → NRC-15.6** into the official **Electron + Rust Native Core** Windows architecture without migrating to Tauri or introducing the CCA Node Sidecar.
- **Key Consolidations Implemented:**
  1. **Unified `--nrc15a` / `DOREMI_ENABLE_NRC15A=1` Policy (`src/main/index.ts`, `src/main/native/experimental-entry.ts`):** Consolidates Native Audio (`not-windows` Utility Process), IRO (`IroResourceCoordinator`), ADPO (`AppVisibilityState` + `powerMonitor`), and ISDE (`NRC-12`) behind one coherent entry flag while preserving all legacy `--nrc02..12` flags and keeping Windows Stable defaults untouched.
  2. **Unified Resource & Native Buffer Authority (`src/main/index.ts`, `src/main/native/audio-ipc.ts`):** Registered `native-audio-pcm-ring` in `IroResourceCoordinator` and wired `updateNativeAudioResourcePolicy({ pressure })` so Main ADPO pressure (`normal`/`elevated`/`critical`) drives Rust's `ResourcePolicyEngine` inside the Utility Process.
  3. **Adaptive Visual Suspension Without Preference Mutation (`src/shared/types/ipc.ts`, `src/renderer/src/utils/animation-policy.ts`):** Propagates `allowNonessentialVisuals` and `pressure` over `app:visibility-changed` so hidden/minimized or critical-pressure states suspend `artworkBlurEnabled` and `diffuseBackdropEnabled` temporarily without overwriting user Glass/Personalization preferences or reducing audio quality.
  4. **Host-Aware ADPO Updates:** Subscribed `connectHostService` state transitions to `applyAdpoPolicy('running')` with clean teardown on `before-quit`.

## B. Native Core Consolidation Matrix (NRC-15.1)
| Component | Before NRC-15A | After NRC-15A | Active Runtime | Evidence |
|---|---|---|---|---|
| `not-core` + `not-audio` + `not-windows` | Opt-in via `--nrc04-native-audio` only | Consolidated under `--nrc15a` + `--nrc04-native-audio` | Electron Utility Process (`nrc04/addon.node`) | `queryCapabilities` `enabled: true` in packaged E2E |
| `IroResourceCoordinator` + `ResourcePolicyEngine` | Separate Main IRO & Utility Process Rust policy | Main ADPO forwards `pressure` to `updateNativeAudioResourcePolicy` + tracks `native-audio-pcm-ring` | Electron Main + Rust Utility Process | `nrc15a-consolidation-and-adaptive.test.ts` PASS |
| `animation-policy.ts` | Checked `isWindowHidden` only | Also honors ADPO `allowNonessentialVisuals` & `pressure` without mutating user prefs | React Renderer | `nrc15a-consolidation-and-adaptive.test.ts` PASS |
| `Connect` (Host/Client/TLS/SPKI) | Electron Main (`src/main/services/connect/*`) | Preserved intact; Host transitions trigger ADPO re-evaluation | Electron Main | `386/386` Node & Electron PASS |
| Tauri Experimental + CCA Sidecar | Active evaluation | Archived as research-only (`Option B` approved) | Research Archive | Protected SHA-256s verified |

## C. Native Audio & DSP Fidelity (NRC-15.2 & NRC-15.3)
- **Supported Codecs:** `FLAC` (`verified`), `ALAC` (`verified`), `WAV_PCM` (`verified`); unsupported formats (e.g. MP3) fall back cleanly to Existing Engine (`nrc04-renderer-integration.test.ts`).
- **WASAPI Modes:** `shared` (`implemented`) and `exclusive` (`implemented`), with single playback ownership and generation-scoped seek preemption (`nrc05-seek-queue.test.ts`).
- **DSP & Pure Audio:** 10-band Graphic EQ, 8-band Parametric RBJ EQ, Preamp, Auto Headroom, ReplayGain, 20 ms clickless crossfade (`max_step < 0.001`), unity Pure Audio bypass, single DSP graph (no double processing) (`dsp.rs` `9/9 PASS`, `nrc08-*` PASS).
- **Honesty Guard:** `HARDWARE_BIT_PERFECT_NOT_VERIFIED` preserved pending physical DAC measurement.

## D. Resource Optimization, Adaptive Profiles & Background/Power (NRC-15.4 → 15.6)
- **Adaptive Modes (`IroResourceCoordinator`):**
  - `conservative`: Auto-selected on `<= 8.5 GiB` RAM, battery, or hidden/minimized (`backgroundConcurrency: 1..2`, `artworkThumbCacheBytes: 2 MiB`, `remoteRawBudgetBytes: 2 MiB`, `libraryPageCacheBudget: 12`).
  - `balanced`: Typical desktop/laptop foreground (`libraryPageCacheBudget: 24`).
  - `expanded`: `>= 15.5 GiB` RAM on AC when idle.
  - `pressure-recovery`: Triggered after `CONSECUTIVE_PRESSURE_SAMPLES = 2` critical samples (hysteresis anti-oscillation); sets `allowNonessentialVisuals: false`, `nextTrackWarmupCapBytes: 0`, triggers reclaim hooks without reducing audio fidelity.
- **IPC:** Bounded `library_query_page` / `library_query_ids` / `library_delta` preserved.

## E. Matched Whole-Process-Tree Benchmark (`NOT NRC-15A Native Core Experimental.exe`)
Measured via CDP + `Win32_Process` tree on the exact packaged executable (`qa/logs/nrc15a/nrc15a-e2e-and-benchmark.json`):

| Workload | Baseline (`default`) | NRC-15A (`--nrc15a`) | Difference | Notes |
|---|---:|---:|---|---|
| **Cold TTI** | `321 ms` | `332 ms` | `+11 ms (+3.4%)` | Includes Utility Process spawn |
| **Idle Private Bytes** | `281.32 MiB` (`4` procs) | `309.94 MiB` (`5` procs) | `+28.62 MiB (+10.2%)` | 5th proc = isolated Rust Utility Process |
| **Idle Working Set** | `405.89 MiB` | `496.91 MiB` | `+91.02 MiB` | ADPO `expanded` on 32 GiB AC desktop |
| **Routes Visited** | — | `11 / 11` (`0` crashes, `0` errors) | — | Clean CDP crawl |
| **Graceful Shutdown** | `true` (`0` residual) | `true` (`0` residual) | Equivalent | Zero orphan processes |

*Note:* Idle RAM does not decrease by 15–25% when the Rust Utility Process is eagerly spawned on a 32 GiB AC desktop (`expanded` mode); the memory optimization benefit of NRC-15A is **bounded caches + pressure reclaim + background/battery throttling** on constrained (`4–8 GiB`) or battery-powered machines, which remain `PHYSICAL_UAT_REQUIRED` on actual 8 GB hardware.

## F. Full Automated Regression (Post-Final-Edit)
| Suite | PASS | FAIL | SKIP / Ignored | Duration | Natural Exit |
|---|---:|---:|---:|---:|---|
| `npm run lint` (`tsc --noEmit`) | 1 | 0 | 0 | <1s | Yes |
| `npm run build` + `verify:build` | 1 | 0 | 0 | 0.6s | Yes |
| `npm run docs:sync -- --check` + `codecs:verify` + `smoke:electron` | 3 | 0 | 0 | <2s | Yes |
| Native Rust (`cargo test`, `native/`) | 31 | 0 | 3 ignored (NRC-01/03 external fixtures) | 0.4s | Yes |
| Full Node Suite (`npm test`, FFmpeg 9.1) | **386** | **0** | **11** | **29.01s** | Yes (`code=0`) |
| Full Electron Suite (`npm run test:electron`, FFmpeg 9.1) | **386** | **0** | **11** | **23.15s** | Yes (`code=0`) |
| Packaged NRC-15A CDP E2E | 11/11 routes | 0 | 0 | 11s | Yes (`0` residual) |

*(Note: `cargo clippy` was skipped because the `clippy` component is not installed for the offline toolchain in this environment; `cargo fmt --check` and `cargo test` passed.)*

## G. Artifact & Protected Hashes
- **NRC-15A Experimental Executable:** `qa/packaged/nrc15a/win-unpacked/NOT NRC-15A Native Core Experimental.exe` (`SHA-256: 7B898FF2A53CDF0E228D4B21D90F3DB47E00458BD4667D2ECBF52F1FC6425654`)
- **Native Addon:** `qa/packaged/nrc15a/win-unpacked/resources/nrc04/addon.node` (`SHA-256: 698CB9CB3E51EC743E87116EB18C111AF9DC210CCCEF330C31710E81955596CB`)
- **Launch Command:** `"qa\packaged\nrc15a\win-unpacked\NOT NRC-15A Native Core Experimental.exe" --nrc15a --diagnostic-profile`
- **Protected Artifacts Verified Unchanged:**
  - FIX5-R2: `31877E145A31FBCFE84CE3568621F4D9056F1C51EDE9EBB4A57992EC28946BE8`
  - CCA: `7A31E2BFEFD80D28A80FF153D005E59FD8A3F88C3F567A7ECAD5A4ACFFA68F05`
  - Windows Stable `v1.0.0`: Intact

## H. Remaining Technical Debt & Handoff to NRC-15B
- **Physical UAT Pending:** Physical DAC Exclusive Mode / bit-perfect hardware verification, 8 GB laptop / battery / Sleep-Resume physical UAT ([`NRC15A_PHYSICAL_UAT_GUIDE.md`](./NRC15A_PHYSICAL_UAT_GUIDE.md)), 60-minute physical soak, and 2-machine Connect LAN/Remote UAT (deferred to **NRC-15B**).
- **Next Phase (NRC-15B — Not Started):** Library & Lyrics consolidation, Audio Analyzer integration, Connect final integration, final security/performance audit, full physical UAT, and Windows Release Candidate.
