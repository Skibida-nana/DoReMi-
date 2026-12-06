# NALI Owner Review Gate Report (`NRC-08` + `NRC-09`)

- **Workstream:** `NALI — Native Audio Processing & Intelligent Library` (`NRC-08` + `NRC-09`)
- **Date:** `2026-12-05`
- **Branch / Base Commit:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)
- **Mode:** Autonomous Antigravity × Codex Multi-Agent Execution
- **Gate Status:** `NALI_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED` · `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_10_NOT_STARTED`

---

## 1. Executive Summary

Workstream **NALI (`NRC-08` + `NRC-09`)** completes Native DSP, EQ, ReplayGain, Volume/Mute, Frame-Based Fades, Pure Audio Bypass, and Bounded Visualization in the Rust Native Audio Engine (`NRC-08`), alongside Bounded SQLite Library Pagination, Incremental Delta Invalidation, and Evidence-Driven Metadata Parser Evaluation (`NRC-09`), plus resolution of `IRO-FIX-01` (`--test-concurrency=4` default in `scripts/run-tests-node.mjs`).

- **NRC-08 Native DSP (`CONTRACT_READY`):**
  - Contract & schema: [NALI_NATIVE_DSP_CONTRACT.md](NALI_NATIVE_DSP_CONTRACT.md) & [src/shared/types/nali-dsp.ts](../../src/shared/types/nali-dsp.ts) (`setDsp`, `queryDsp`, `queryVisualization` over `native-audio:request`).
  - Rust DSP (`not-audio` + `not-windows`): 10-band Graphic EQ (31–16,000 Hz, outer shelves + Q=1.41 peaks), 8-band Parametric EQ (20–20,000 Hz capped at 48% sample rate, Q 0.1–18, ±12 dB), preamp, estimated AutoHeadroom, track/album ReplayGain with clipping prevention, mute/linear volume, source-frame boundary fades (0.5/1/2/3s), 20 ms live-update crossfading, zero heap allocations on WASAPI render callback, and bounded 32-bin post-DSP visualization meter.
  - Pure Audio preservation: passes original PCM bytes directly to WASAPI Exclusive with no DSP processor or meter attached (`unity_preserves_every_pcm_byte` verified across all 5 PCM encodings).
  - Renderer integration ([native-audio-adapter.ts](../../src/renderer/src/player/native-audio-adapter.ts), [audio-engine.ts](../../src/renderer/src/player/audio-engine.ts), [AudioLabPage.tsx](../../src/renderer/src/pages/AudioLabPage.tsx)): Single Playback Ownership (skips WebAudio `AudioDspGraph` when `activeTrackEngine === 'native'`, preventing double DSP), stages DSP before `openTrack`, resets revision per generation, polls visualization at <=10 Hz, and disables visualization under Pure Audio.
- **NRC-09 Intelligent Library & Metadata Evaluation:**
  - Bounded Query API ([NALI_LIBRARY_CONTRACT.md](NALI_LIBRARY_CONTRACT.md), [src/shared/types/nali-library.ts](../../src/shared/types/nali-library.ts), [track-repository.ts](../../src/main/database/track-repository.ts), [library-service.ts](../../src/main/services/library-service.ts), [artwork-service.ts](../../src/main/services/artwork-service.ts), [register-ipc.ts](../../src/main/ipc/register-ipc.ts), [preload/index.ts](../../src/preload/index.ts), [library-store.ts](../../src/renderer/src/stores/library-store.ts)): `LIBRARY_GET_SUMMARY`, `LIBRARY_QUERY_PAGE`, `LIBRARY_QUERY_IDS`, `LIBRARY_DELTA` with deterministic `norm_search` Vietnamese SQLite function and 24-page bounded Renderer LRU cache.
  - **1k–50k Benchmark (`qa/logs/nali/library-benchmark.json`):**
    - `1,000` tracks: `fullSnapshotBytes = 1,415,872 B` (`4.13 ms`) -> `summary + page100 = 30,463 B` (`0.30 + 1.81 ms`), **97.85% IPC reduction**.
    - `10,000` tracks: `14,199,653 B` (`30.25 ms`) -> `30,470 B` (`1.20 + 11.61 ms`), **99.79% IPC reduction**.
    - `25,000` tracks: `35,568,956 B` (`72.25 ms`) -> `30,470 B` (`2.84 + 28.23 ms`), **99.91% IPC reduction**.
    - `50,000` tracks: `71,184,456 B` (`177.00 ms`) -> `30,470 B` (`5.19 + 58.92 ms`), **99.96% IPC reduction**; `queryIds` returned all `48,000` available IDs in `20.38 ms`.
  - **Symphonia vs `music-metadata` Decision (`ADR-061`):** Retain `music-metadata` and SQLite v10 (`docs/native-core/NALI_BACKEND_CHECKPOINT.md`). While Symphonia matched FLAC at `32,055` vs `2,071` reads/s (`15.5×`), it missed ALAC sample rate/bit depth/ReplayGain, skipped WAV ID3 tags, and lacked the MPEG demuxer in the offline lock.
- **`IRO-FIX-01` & `IRO-UAT-01` Automation:**
  - `scripts/run-tests-node.mjs` now defaults to `--test-concurrency=4`, eliminating CPU contention timeout in `phase64-playback-handover-e2e.test.ts`.
  - `IRO-UAT-01` automated test in `tests/nrc09-library-query.test.ts` verified exact byte parity on artwork revisit after LRU pressure eviction.

---

## 2. Verification Summary (All Run After Final Code Edit)

| Check | Result | Scope / Notes |
| --- | --- | --- |
| Rust `cargo +1.100.1 fmt --check` | **PASS** | `native/` workspace |
| Rust `cargo +1.100.1 clippy --offline --locked --all-targets -- -D warnings` | **PASS** | `not-core`, `not-audio`, `not-windows` |
| Rust `cargo +1.100.1 test --offline --locked -- --include-ignored` | **22 PASS / 0 FAIL** | Includes 6 new DSP tests + zero-alloc render test |
| TypeScript `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production `npm run build` (`electron-vite` + `verify-build`) | **PASS** | Main, Preload, Renderer verified |
| Docs & Codecs (`docs:sync -- --check`, `codecs:verify`) | **PASS** | `USER_GUIDE.md` matches `v1.0.0` |
| Unpackaged `npm run smoke:electron` | **PASS** | `electron=45.4.1, rootChildren=2, diagLogs=1` |
| Packaged `NOT NRC-09 NALI Experimental.exe` (`disabled` & `enabled`) | **PASS (both)** | `smoke-electron --exe ...` with `DOREMI_ENABLE_NATIVE_AUDIO=0` & `1` |
| Full Node Suite (`npm test` with FFmpeg 9.1, concurrency=4) | **357 PASS / 0 FAIL / 11 SKIP** | 368 tests, `29.29 s` (`qa/logs/nali/full-node-test.log`) |
| Full Electron Suite (`npm run test:electron` with FFmpeg 9.1) | **357 PASS / 0 FAIL / 11 SKIP** | 368 tests, `23.20 s` (`qa/logs/nali/full-electron-test.log`) |
| Electron SQLite + NRC-09 Library Suite (`nrc09-library-query`, `library-service`, `database`) | **7 PASS / 0 FAIL** | 50k IPC reduction `99.95%` + `IRO-UAT-01` |

### Protected & Experimental Binary SHA-256 Verification
- `release/v1.0.0/NOT-1.0.0-x64-setup.exe`: `3B42FDDAB987B4344758C9EAB9E09B5E47EAD9B41F00EDF2462A0A6234C59AF1` (**PRESERVED**)
- `release/v1.0.0/NOT-1.0.0-x64-portable.exe`: `E6CC411E451FA024DC1F5116C71C0967B42B8CDF15E08E461A89365613D70092` (**PRESERVED**)
- `release/v1.0.0/NOT-1.0.0-x64-portable.zip`: `E29BD55EFC4C446391AF2E00C84C34933CC25872E50FF849277F55BCF901EC7E` (**PRESERVED**)
- `qa/packaged/nrc04/win-unpacked/NOT NRC-04 Experimental.exe`: `83F7388D39235BCAD58F8D50C0ABD95F91DEDF9B9C641D7AC51E118BBE0EECE3` (**PRESERVED**)
- `qa/packaged/nrc07/win-unpacked/NOT NRC-07 IRO Experimental.exe`: `76112DE9612029AC2A72ED2B895C5D31B8A9E5916F7C51DCDA83642CD17F1C91` (**PRESERVED**)
- `qa/packaged/nrc09/win-unpacked/NOT NRC-09 NALI Experimental.exe`: `30F624B36B33B9E689D609214B9B0A4684D04F9EB20B27E13015D3FEBF2D1669` (**NEW EXPERIMENTAL**)

---

## 3. Physical UAT & Remaining Boundaries

- **Physical DAC / Hardware Output:** `HARDWARE_BIT_PERFECT_NOT_VERIFIED` — physical DAC bit-perfect lock, sustained listening on the target 8 GB Windows laptop, and live listening for EQ/ReplayGain/Pure Audio transitions require physical UAT per [NALI_PHYSICAL_UAT_GUIDE.md](NALI_PHYSICAL_UAT_GUIDE.md).
- **Protected Areas Untouched:** SQLite schema remains `v10` (`migrations.ts` untouched), Android remains `PAUSED`, Focus Vinyl / Radial Lyrics / Editorial Gallery 7 cards preserved, `NRC-10` not started.
