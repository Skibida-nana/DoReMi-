# NỐT 2.0 M02 — Consolidated Architecture Feasibility & Benchmark Report (M02-R08)

- **Target Question:** Can NỐT 2.0 eliminate Electron and Node.js from the Windows runtime while preserving audio quality, existing SQLite libraries, Android Phone compatibility, and improving resource efficiency & maintainability?
- **Technical Answer:** **YES — PROVEN WITH EMPIRICAL EVIDENCE.**

## 1. Direct Answers to All 10 Core M02 Questions

1. **Can NỐT eliminate Electron from Windows runtime?** **Yes.** Packaged `not-2-m02-poc.exe` (`16.15 MiB`) and NSIS installer (`6.29 MiB`) run completely standalone on Windows WebView2 with `0` Electron binaries, `0` Node runtime, and `0` `addon.node`.
2. **Which existing Rust crates are directly reused?** **`not-audio` (100% as-is)**, **`not-core` (100% as-is)**, **`not-android-jni` (100% as-is on Android)**, and **~95% of `not-windows/src/audio/{output,endpoint,dsp,mod}.rs`** extracted into N-API-free `not-windows-audio` (`rlib`).
3. **Does Native Audio Engine preserve quality and features?** **Yes.** 5/5 lossless fixtures (WAV 16/44.1, FLAC 16/44.1, ALAC 16/44.1, FLAC 24/96, FLAC 24/192) matched FFmpeg reference PCM SHA-256 bit-for-bit with `dsp_bypass_bit_exact = true`; real WASAPI Shared & Exclusive (0 fallback on Realtek) played smoothly at `8.46 ms` open-to-play latency. Lossy decoders (MP3/AAC/OGG/Opus) are scoped for M03.
4. **Can Tauri handle all required desktop shell behaviors?** **Yes.** Window controls, tray, single-instance, native file/folder dialogs, global media shortcuts, scoped asset protocol, strict CSP, and clean worker shutdown all built and verified. Secondary MiniPlayer `WebviewWindow` and Windows SMTC are cleanly scoped for M03/M06.
5. **Is Rust SQLite compatible with existing user databases?** **Yes.** `rusqlite` (`bundled` + `backup`) read the verified M00 clone (`882` tracks, `130` albums, `107` artists, `5` playlists / `93` ordered entries, `3` favorites, `integrity = ok`, `fk = 0`) with Vietnamese accent-insensitive search, pagination, Online Backup API, WAL, commit, rollback on FK error, and corrupt-DB rejection.
6. **Can the Pure-Rust Host serve the existing Android Client?** **Yes — with ZERO Android code changes.** Unmodified Android M01-R11 APK (`637f740`) on `NOT_Phone_QA` paired via TLS/SPKI, loaded catalog, streamed FLAC & ALAC via Media3 with HTTP `206` Range seek, silently reconnected after Host restart, and failed closed on `403 ACCESS_REVOKED`.
7. **Does the new architecture bring real resource & maintenance gains?** **Yes.** Eliminating Electron + Node + N-API cuts installer footprint by **-95.1%** (`129.64 → 6.29 MiB` POC), full-tree idle Private RAM by **-48.6%** (`437.45 → 224.75 MiB` POC including all 6 WebView2 processes), cold start by **-47.6%** (`745.5 → 390.63 ms`), and Host RAM by **>10×** (`3.27 MiB` pure Rust vs `34.7–72.9 MiB` Node sidecar), while permanently removing Node ABI rebuild & ASAR junction failures (`M01-R11-PKG-001`).
8. **Does it introduce unnecessary complexity?** **Manageable & net-lower long term.** Upfront migration effort across M03–M06 (porting SQLite repos, Host V2 full features, and consolidating `216` IPC channels into `~110` commands + `2` Channels) is real, and stock `tauri-plugin-updater` lacks `.blockmap` delta patches (`ADR-007`), but long-term maintenance drops significantly by unifying Windows & Android around one Rust core.
9–10. **UI/UX Direction & Identity:** See `NOT_2_0_M02_DESIGN_DIRECTION.md` and `NOT_2_0_M02_DESIGN_CONCEPT_COMPARISON.md` (3 original interactive concepts evaluated; **Concept A — Editorial Listening Room** + targeted Concept B/C polish recommended for Owner choice at G02).

## 2. Honest Benchmark Comparison (Windows M01-R11 Electron vs M02 Tauri POC)

Full raw data: [`NOT_2_0_M02_BENCHMARK_COMPARISON.csv`](./NOT_2_0_M02_BENCHMARK_COMPARISON.csv) & [`logs/m02-r08-benchmark-raw.json`](./logs/m02-r08-benchmark-raw.json).

| Metric | Electron M01-R11 (`db76bf4`) | Tauri 2 M02 POC (`feature/not-2.0-tauri-poc`) | Delta | Comparability & Caveat |
|---|---:|---:|---:|---|
| **Cold Start Median** | `745.5 ms` | **`390.63 ms`** (`347.92 ms` internal) | **-47.6%** | POC frontend bundle (`256 KB`) is smaller than full 18-page M01 app |
| **Cold Start p95** | `791.7 ms` | **`722.07 ms`** (`524.53 ms` internal) | **-8.8%** | Run #1 warms OS WebView2 cache; runs #2–10 clustered `384–405 ms` |
| **Warm Start Median** | `782.1 ms` | **`393.18 ms`** | **-49.7%** | Same isolated profile across 5 runs |
| **Idle `t=5s` Full Tree (WS / Priv)** | `497.16 / 478.14 MiB` | **`368.92 / 224.18 MiB`** (`7` procs) | **-25.8% / -53.1%** | Includes `not-2-m02-poc.exe` (`6.16 MiB` Priv) + ALL 6 `msedgewebview2.exe` procs |
| **Idle `t=30s` Full Tree (WS / Priv)** | `466.58 / 437.45 MiB` | **`380.87 / 224.75 MiB`** (`7` procs) | **-18.4% / -48.6%** | **Projection:** Full M06 UI will add ~35–80 MiB WebView2 renderer RAM → projected `260–310 MiB` Priv (still ~30–40% below Electron) |
| **Idle CPU (`t=5s → 30s`)** | — | **`0.25%`** avg | — | Quiet across entire 7-process tree |
| **Pure-Rust Host Alone (No WebView)** | `34.72–72.88 MiB` *(NRC-14 Node Sidecar)* | **`3.27 MiB` Priv / `13.13 MiB` WS** (`1` proc) | **>-90%** | Real TLS 1.2 + Axum + mDNS server |
| **NSIS Installer Size** | `129.64 MiB` (`v1.2.0`) | **`6.29 MiB`** (incl. WebView2 bootstrapper) | **-95.1%** | Projected full NỐT 2.0 installer: `~8–12 MiB` |
| **Unpacked Main Exe Size** | `238.40 MiB` (`NOT.exe`) | **`16.15 MiB`** (`not-2-m02-poc.exe`) | **-93.2%** | Uses Windows system shared WebView2 runtime |
| **Native Open→WASAPI Play Latency** | — | **`8.46 ms`** avg | — | 118× faster than `1,000 ms` local budget |
| **IPC `serde` Roundtrip** | — | **`1.96 µs`** | — | Negligible CPU overhead; Telemetry `10.7 Hz` ON / `0.0 Hz` OFF |
| **Residual Processes on Exit** | `0` | **`0`** | `0` | Clean thread & server teardown |

## 3. Complete ADR Index
- [`ADR-001_TAURI_ARCHITECTURE.md`](./adr/ADR-001_TAURI_ARCHITECTURE.md)
- [`ADR-002_RUST_AUDIO_INTEGRATION.md`](./adr/ADR-002_RUST_AUDIO_INTEGRATION.md)
- [`ADR-003_SQLITE_STORAGE_MIGRATION.md`](./adr/ADR-003_SQLITE_STORAGE_MIGRATION.md)
- [`ADR-004_HOST_CLIENT_PROTOCOL.md`](./adr/ADR-004_HOST_CLIENT_PROTOCOL.md)
- [`ADR-005_ANDROID_PLATFORM_STRATEGY.md`](./adr/ADR-005_ANDROID_PLATFORM_STRATEGY.md)
- [`ADR-006_IPC_AND_SECURITY.md`](./adr/ADR-006_IPC_AND_SECURITY.md)
- [`ADR-007_PACKAGING_AND_UPDATER.md`](./adr/ADR-007_PACKAGING_AND_UPDATER.md)
