# NỐT — Windows + Android Integration, Host Audit & Release Report (Section 25)

- **Date:** 2026-12-29
- **Status:** `TECHNICAL_PASS_OWNER_PHYSICAL_UAT_REQUIRED`
- **Execution Team:** Antigravity IDE + OpenAI Codex CLI (`0.172.0`)
- **Windows Version:** `2.0.0-m05.ecosystem` (Tauri 2 + Pure-Rust `not-audio` / `not-storage` / `not-connect`, zero Electron/Node/FFmpeg)
- **Android Version:** `1.0.0-rc.14-hotfix.2-debug` (`versionCode: 10116`, branch `feature/not-android-ui-ux-refinement`, HEAD `a7fa244`)
- **Windows Stable (`release/v1.2.0/`):** **100% Untouched** (`git status --short -- release/v1.2.0/` empty).

---

## 1. Windows Host Audit & Root Causes Fixed

| Component | Audit Finding (Root Cause) | Implemented Fix | File |
| :--- | :--- | :--- | :--- |
| **Track Lookup & Artwork Hash** | `StorageCatalogProvider::get_track` scanned up to 5,000 tracks in memory (`O(N)`); `to_wire_dto()` hardcoded `"artworkHash": null`, disabling Android cross-track album dedup (`ak + v`). | Added indexed `get_track_by_id` (`O(log n)` SQLite) with `COALESCE(ta.embedded_hash, ta.folder_hash)` and local/available sharing predicates. | [`native/crates/not-storage/src/search.rs`](../../../native/crates/not-storage/src/search.rs) |
| **Thumbnail Serving & Cache** | Host served raw full-res embedded artwork (`~800 KiB+`/track) on every list request (`32,190,176 B` across 40 tracks) and keyed cache per `track_id`. | Added pure-Rust `image` (`0.25.10`) `256px` JPEG thumbnail downscaling (`?size=thumb`), shared `artwork_hash:size` LRU cache, and `ETag` / `304 Not Modified`. | [`native/crates/not-connect/src/catalog.rs`](../../../native/crates/not-connect/src/catalog.rs) |
| **HTTP Cache & Concurrency** | Decoding ran synchronously on request handlers; cold bursts could compete with playback. | Offloaded decoding to `tokio::task::spawn_blocking` gated by `Semaphore(2)`, with `Cache-Control: private, max-age=86400`. | [`native/crates/not-connect/src/server.rs`](../../../native/crates/not-connect/src/server.rs) |
| **Waveform Density & Contract** | Host defaulted to 120 bins without `?bins=` parameter; Android client did not request `360` bins. | Added `?bins=` (`240` default, clamped `64..=360`) + `"ok": true` in Host JSON; updated Android `NotConnectClient.kt` (`a7fa244`) to request `?bins=360`. | [`server.rs`](../../../native/crates/not-connect/src/server.rs), `NotConnectClient.kt` |

---

## 2. Release Artifacts & Verification (`qa/packaged/not-2.0-win-android-refinement/`)

| Platform | Artifact | Version / Code | Size (Bytes) | SHA-256 |
| :--- | :--- | :--- | ---: | :--- |
| **Windows** | Unpacked Exe ([`not-2-win-android-refinement.exe`](../../../qa/packaged/not-2.0-win-android-refinement/windows/unpacked/not-2-win-android-refinement.exe)) | `2.0.0-m05.ecosystem` | `23,789,568` | `E061B9BA6421B4148A621E4D9FE93A78CFC84F6E3DAB90F6E9C335C33B02C8C7` |
| **Windows** | NSIS Installer ([`NOT-2.0-Win-Android-Refinement-x64-setup.exe`](../../../qa/packaged/not-2.0-win-android-refinement/windows/NOT-2.0-Win-Android-Refinement-x64-setup.exe)) | `2.0.0-m05.ecosystem` | `8,525,986` | `7EF51E6B34866FADC4604AE1EF9E289707CD05E519804A3F458190E9289D6EC1` |
| **Windows** | Portable Exe ([`NOT-2.0-Win-Android-Refinement-x64-portable.exe`](../../../qa/packaged/not-2.0-win-android-refinement/windows/NOT-2.0-Win-Android-Refinement-x64-portable.exe)) | `2.0.0-m05.ecosystem` | `23,789,568` | `E061B9BA6421B4148A621E4D9FE93A78CFC84F6E3DAB90F6E9C335C33B02C8C7` |
| **Windows** | Portable Zip ([`NOT-2.0-Win-Android-Refinement-x64-portable.zip`](../../../qa/packaged/not-2.0-win-android-refinement/windows/NOT-2.0-Win-Android-Refinement-x64-portable.zip)) | `2.0.0-m05.ecosystem` | `8,719,134` | `626FBFBC2C4C46B8B7B659EDF4C23E58AB6CFA347E01E552C098C1EA6F9C11E1` |
| **Android** | Debug APK ([`not-android-ui-refinement-debug.apk`](../../../qa/packaged/not-2.0-win-android-refinement/android/not-android-ui-refinement-debug.apk)) | `1.0.0-rc.14-hotfix.2-debug` (`10116`) | `12,531,322` | `4E6135A215248E73749E50F051531A22A8C593AC62AB4ED99DA8A0F543D9BFA1` |

- **Windows Smoke & Isolation:** `--smoke --data-dir=<temp>` **PASS (`exit 0`, `startupMs: 415.46 ms`, `0` Electron/Node/FFmpeg)**; `--smoke --data-dir="%APPDATA%\Lossless Player"` **PASS (`exit 91` Isolation Guard)**.
- **Incremental Update Regression:** `npx tsx --test tests/iur-update-system.test.ts` **11/11 PASS**.
- **Rust Workspace & Tauri Tests:** `cargo test --manifest-path native/Cargo.toml` **100% PASS** (including nonlocal track `404` rejection, `?size=thumb`, `ETag`/`304`, `?bins=360`, `shuffle`); `tauri-m04` **9/9 PASS**.

---

## 3. Cross-Platform Compatibility Matrix (14 Scenarios)

Evidence source: [`evidence/win-android-integration.json`](./evidence/win-android-integration.json) executed on `NOT_Phone_QA` + `not-2-win-android-refinement.exe --headless-host` over ADB-reversed loopback (`127.0.0.1:48635`).

| # | Scenario | Status | Measured Evidence & Honest Scope Notes |
| :-: | :--- | :--- | :--- |
| 1 | Windows local playback | **PASS** | `not-windows-audio` WASAPI/DSP + `--smoke` `exit 0` (`wasapiDeviceCount: 3`). |
| 2 | Android local playback | **PASS** | Local FLAC scan + `playQueue` active (`isPlaying: true`). |
| 3 | New Android ↔ New Windows Host | **PASS** | Paired & fetched 40 tracks with non-null `artworkHash` (`5e6b6f579015ccb3246e1309-art`). |
| 4 | New Android ↔ Windows Stable `v1.2.0` | **CONTRACT_VERIFIED** | `v1.2.0` `host-service.ts` supports `?size=thumb` and has no `/waveform` route (graceful fallback on Android); live `v1.2.0` GUI test deferred to Owner UAT. |
| 5 | Artwork loading over LAN | **PASS** | 40/40 Cold `245 ms`, Warm **`1 ms`**, `networkFetches: 5`, `dedupHits: 25`, `memoryHits: 15`, **`bytesDownloaded: 73,515 B` (-99.77% vs `32,190,176 B`)**. *(Loopback via ADB reverse on emulator.)* |
| 6 | Waveform loading over LAN | **PASS** | `bins: 360`, `source: "not-audio-pure-rust"`, `ok: true`. |
| 7 | Remote seek | **PASS** | `seekTo(1800)` → `positionMs: 2185`. |
| 8 | Rapid track switching | **PASS** | 5 rapid switches → `currentTrack.id` landed on `m05-fixture-6`. |
| 9 | Host Shuffle | **PASS** | `connectHostRecommendations(shuffleEnabled: true)` → `10` tracks (`source: "host-shuffle-independent"`). |
| 10 | Host autoplay | **PASS** | Verified queue advance via `nextTrack()` (`m05-fixture-2`). |
| 11 | Reconnect | **PASS** | `connectDisconnectClient` → `connectToRememberedHost` (`status: "connected"`). |
| 12 | Host restart | **PASS** | Killed & restarted Host on same `dataDir` → `hostIdPreserved: true`, `pairedDevices: 1`, reconnected. |
| 13 | Windows playback independence | **PASS (Contract)** | Host `/stream` & `/playback/shuffle` are read-only and do not mutate desktop `PlaybackEngine`. |
| 14 | Android background playback | **PASS** | `HOME` + `KEYCODE_SLEEP`/`WAKEUP` → `isPlaying: true`. |

---

## 4. Codex Round 3 Cross-Review & Protected-Path Note

- **Codex Round 3 (`codex-cli 0.172.0`):** Logged at [`codex-logs/round3-win-android-integration.md`](./codex-logs/round3-win-android-integration.md). Flagged 2 P1 + 4 P2 findings (local/available filter in `get_track_by_id`, `Cache-Control: private`, `embedded_hash`/`folder_hash` alignment, `Semaphore(2)` decode cap, nullable SQL title/album normalization, nonlocal track `404` tests & honest E2E scoping). **All 6 findings were fixed, rebuilt, and re-verified.**
- **Protected UI Note:** Zero files under `src/renderer/` or `tauri-m04/src/` were modified in this sprint (pre-existing uncommitted diffs vs `1a05feb` belong to prior M05–M06 work). `release/v1.2.0/` is 100% clean.
