# ISDE (NRC-12) — Final Product Owner Review Report

**Workstream:** **ISDE — Intelligent Streaming Data Engine (`NRC-12` — Intelligent LAN & Remote Streaming Optimization)**
**Branch / Base:** `feature/nrc-windows-native-core` (base `ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)
**Execution Mode:** Autonomous Antigravity × Codex Collaboration
**Experimental Artifact:** [`qa/packaged/nrc12/win-unpacked/NOT NRC-12 ISDE Experimental.exe`](file:///g:/Source%20code%20DoReMi/qa/packaged/nrc12/win-unpacked/NOT%20NRC-12%20ISDE%20Experimental.exe) (`SHA-256: F98A508E896AC0521ED0310C8445C7288AA907EF77E7F182ABEE7224676153AC`)
**Verdict:** **`ISDE_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`** · `ADPO_PRODUCT_OWNER_UAT_PASS_WITH_OPEN_ITEMS` (`26 PASS / 0 FAIL / 4 N/A / 0 NOT_RUN`) · `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_13_NOT_STARTED`

---

## A. Executive Summary

1. **ADPO Prior UAT Baseline Recorded:** Product Owner UAT for `NRC-10/11` recorded as **`26 PASS / 0 FAIL / 4 N/A / 0 NOT_RUN`** (`ADPO_PRODUCT_OWNER_UAT_PASS_WITH_OPEN_ITEMS`; laptop battery/8GB physical tests remain `N/A` on desktop host).
2. **Evidence-Based Native Source Adapter Decision (Codex Agent A):** Evaluated Option A (`not-audio` bounded `MediaSource` IPC bridge), Option B (Native network client), and Option C (Existing Engine optimization) across **10 real audio layouts** (WAV 16/44.1 & 24/96, FLAC, FLAC+PICTURE, ALAC front/tail `moov` at 16/44.1 & 24/96). **Decision: Retain Option C (Existing Engine)** for both LAN and Remote playback ([`NRC_12_NATIVE_SOURCE_EVALUATION.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_12_NATIVE_SOURCE_EVALUATION.md), [`ISDE_STREAMING_CONTRACT.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/ISDE_STREAMING_CONTRACT.md)).
3. **ISDE-04/05 Tail-`moov` ALAC Optimization:** Replaced the separate 16-byte box-header HTTP Range round trip in [`RemoteAlacStreamManager.resolveEntry`](file:///g:/Source%20code%20DoReMi/src/main/services/connect/remote-alac-decoder.ts) with a bounded 128 KiB tail window (`tailWindowStart` / `tailWindowBuf`), cutting tail-`moov` probe from **3 Range requests → 2 Range requests** (saving 1 full RTT on Remote HTTPS).
4. **ISDE Runtime Flag:** Exposed `--nrc12-isde` / `DOREMI_ENABLE_ISDE=1` in [`src/main/index.ts`](file:///g:/Source%20code%20DoReMi/src/main/index.ts), enabling ISDE together with ADPO + IRO adaptive policies without altering default behavior.
5. **Protected Invariants Preserved:** All 8 prior protected binary SHA-256 hashes, SQLite `v10`, Android `PAUSED`, Focus Vinyl / Radial Lyrics / Glass UI / Audio Lab (`NALI-FIX1`), and Pure Audio / lossless fidelity guarantees are 100% intact.

---

## B. Native Source Adapter Evaluation (Codex Agent A)

- **Artifact:** [`native/crates/not-audio/src/decoder/source_eval.rs`](file:///g:/Source%20code%20DoReMi/native/crates/not-audio/src/decoder/source_eval.rs), [`qa/logs/isde/native-source-eval.json`](file:///g:/Source%20code%20DoReMi/qa/logs/isde/native-source-eval.json)
- **Findings:**
  - Bounded Option A reader produced byte-identical PCM across all 10 layouts and seeks.
  - However, Option B duplicates TLS/SPKI pinning, pairing, and revocation owned by Electron Main; and Symphonia visited EOF even on front-`moov` ALAC (`14–15` reads, `640–807 KB` fills) and FLAC+PICTURE (`327–360 KB` startup).
  - Option C avoids IPC copy/cancellation complexity while preserving Main's single security authority and `RemotePlaybackBuffer` / `RemoteAlacStreamManager` optimizations.

---

## C. Loopback Network Profile Benchmark (`qa/logs/isde/streaming-benchmark.json`)

Executed [`scripts/nrc12/benchmark-streaming.ts`](file:///g:/Source%20code%20DoReMi/scripts/nrc12/benchmark-streaming.ts) against real [`ConnectAudioStreamingService`](file:///g:/Source%20code%20DoReMi/src/main/services/connect/audio-streaming-service.ts) + `ResourceBudgetManager` + [`RemotePlaybackBuffer`](file:///g:/Source%20code%20DoReMi/src/main/services/connect/remote-playback-buffer.ts) + [`RemoteAlacStreamManager`](file:///g:/Source%20code%20DoReMi/src/main/services/connect/remote-alac-decoder.ts) over loopback HTTP with simulated RTT/bandwidth shaping (**lab loopback only — not two-machine physical LAN/Remote**):

| Profile | RTT / BW | FLAC 24/96 1st Block | FLAC Cached Seek | ALAC Front `moov` (probe reqs / 1st PCM) | ALAC Tail `moov` (probe reqs / 1st PCM) | FLAC SHA-256 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `fast-lan` | `2 ms` / `50 MiB/s` | `36.23 ms` | `0.76 ms` | `1` req / `76.61 ms` | **`2` reqs** / `69.92 ms` | Match |
| `fast-remote` | `30 ms` / `5 MiB/s` | `84.84 ms` | `0.58 ms` | `1` req / `230.34 ms` | **`2` reqs** / `265.47 ms` | Match |
| `restricted-remote` | `150 ms` / `384 KiB/s` | `596.00 ms` | `0.33 ms` | `1` req / `1941.48 ms` | **`2` reqs** / `2126.55 ms` | Match |

- **LAN → Remote Handover Byte Integrity:** Split at byte `81585` (`fast-lan` → `fast-remote` with `x-doremi-source-revision` check `163170:1796483914641`): **`sha256Match: true`**.
- **Foreground-Priority Admission Check:** `warmup` without an active foreground stream was rejected (`warmed: false`), confirming Phase 6.6.7 FIX2 foreground priority remains strictly enforced.
- **Standalone Tail-`moov` Test (`tests/nrc12-isde-streaming.test.ts`):** `91.91 ms` at `40 ms` simulated RTT with **2 coalesced Range requests** (`qa/logs/isde/tail-moov-probe-benchmark.json`).

---

## D. Full Verification After Final Source Edit

| Check | Result | Notes |
| :--- | :--- | :--- |
| Rust `cargo +1.100.1 fmt --check` | **PASS** | `native/` |
| Rust `cargo +1.100.1 clippy --offline --locked --all-targets -- -D warnings` | **PASS** | 0 warnings |
| Rust `cargo +1.100.1 test --offline --locked -- --include-ignored` | **PASS** | Workspace tests pass |
| `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| `npm run build` + `verify-build` | **PASS** | Clean |
| `npm run docs:sync -- --check` | **PASS** | `docs/USER_GUIDE.md` matches `v1.0.0` |
| `npm run codecs:verify` | **PASS** | `manifest.json` OK |
| `smoke-electron.mjs` (`NOT NRC-12 ISDE Experimental.exe`, default) | **PASS** | `packaged=true, electron=45.4.1` |
| `smoke-electron.mjs` (`DOREMI_ENABLE_ISDE=1`) | **PASS** | `packaged=true, electron=45.4.1` |
| Packaged Audio Lab E2E (`verify-packaged-ui.mjs`) | **PASS** | `passed: true` (`qa/logs/isde/packaged-audiolab-e2e.json`) |
| `npm test` (Node, FFmpeg 9.1, concurrency=4) | **PASS** | `374` total: **`363` pass, `0` fail, `11` skipped** |
| `npm run test:electron` (Electron, FFmpeg 9.1) | **PASS** | `374` total: **`363` pass, `0` fail, `11` skipped** |
| `tests/nrc09-library-query.test.ts` + `library-service.test.ts` + `database.test.ts` | **PASS** | **`7/7` pass** (`50k` IPC reduction `99.95%`) |
| `tests/nrc12-isde-streaming.test.ts` | **PASS** | **`2/2` pass** |

---

## E. Protected Binary SHA-256 Verification (9/9 Verified)

- `release\v1.0.0\NOT-1.0.0-x64-setup.exe`: `3B42FDDAB987B4344758C9EAB9E09B5E47EAD9B41F00EDF2462A0A6234C59AF1` (preserved)
- `release\v1.0.0\NOT-1.0.0-x64-portable.exe`: `E6CC411E451FA024DC1F5116C71C0967B42B8CDF15E08E461A89365613D70092` (preserved)
- `release\v1.0.0\NOT-1.0.0-x64-portable.zip`: `E29BD55EFC4C446391AF2E00C84C34933CC25872E50FF849277F55BCF901EC7E` (preserved)
- `qa\packaged\nrc04\win-unpacked\NOT NRC-04 Experimental.exe`: `83F7388D39235BCAD58F8D50C0ABD95F91DEDF9B9C641D7AC51E118BBE0EECE3` (preserved)
- `qa\packaged\nrc07\win-unpacked\NOT NRC-07 IRO Experimental.exe`: `76112DE9612029AC2A72ED2B895C5D31B8A9E5916F7C51DCDA83642CD17F1C91` (preserved)
- `qa\packaged\nrc09\win-unpacked\NOT NRC-09 NALI Experimental.exe`: `30F624B36B33B9E689D609214B9B0A4684D04F9EB20B27E13015D3FEBF2D1669` (preserved)
- `qa\packaged\nrc09-uat-fix1\win-unpacked\NOT NRC-09 NALI UAT FIX1 Experimental.exe`: `B7F365362F545C9D9FC708CDBA3678137F6EBB394A2B967E983B43EC0F06425C` (preserved)
- `qa\packaged\nrc11\win-unpacked\NOT NRC-11 ADPO Experimental.exe`: `2C2DFEF62C7437C1853B86AF50CEDAE290B05FA4F131DBEC5C399D24BFB39EF9` (preserved)
- `qa\packaged\nrc12\win-unpacked\NOT NRC-12 ISDE Experimental.exe`: `F98A508E896AC0521ED0310C8445C7288AA907EF77E7F182ABEE7224676153AC` (**new**)

---

## F. Open Items & Research-Only Proposal for `NRC-13`

- **Open Physical Items:**
  - `ISDE_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED` — two-machine physical Host/Client UAT using [`NRC_12_PHYSICAL_UAT_GUIDE.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_12_PHYSICAL_UAT_GUIDE.md) (`15` checks).
  - `HARDWARE_BIT_PERFECT_NOT_VERIFIED` — physical external DAC bit-perfect probe remains open.
  - `PHYSICAL_8GB_BENCHMARK_PENDING` — 8 GB U-series laptop battery benchmark remains open.
- **Research-Only Proposal for `NRC-13` (NOT Started):**
  - *Cross-Platform Audio Core Stabilization & Hardware Bit-Perfect Verification*: formalize the `not-audio` / `not-core` trait boundaries for future Android reuse (still `PAUSED` until explicitly approved), execute external DAC bit-perfect verification on Windows WASAPI Exclusive, and prepare a unified Production RC candidate only after Product Owner signs off on ISDE + ADPO UATs.
