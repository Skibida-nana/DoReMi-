# NỐT 2.0 — M01 Consolidated Execution Report

**Execution Mode:** `ANTIGRAVITY_ONLY`  
**Previous Gate:** `M00_PARTIAL_PHYSICAL_BLOCKERS`  
**Target Gate:** `G01 — Stable Legacy Reference`  
**Policy:** `INTERNAL_REFERENCE_BUILD_ONLY`

## 1. Execution Summary (Runs `M01-R00` .. `M01-R10`)
- **`M01-R00` (`5d62ef2`)**: Reconciled `NOT_2_0_UAT_CHECKLIST.md`, `NOT_FEATURE_INVENTORY_20261226.md`, and restored `docs/release/NOT_PROTECTED_FEATURE_CONTRACT.md` from `c8bcf45`. Created isolated M01 branches on Windows (`fix/not-2.0-m01-stabilization`) and Android (`fix/not-2.0-m01-android-stabilization`).
- **`M01-R01` (`6409291`)**: Upgraded `NotLibraryDatabase` to `DB_VERSION = 2` (relaxed `playlist_tracks` FK for remote tracks, idempotent migration, `schemaVersion = 2` URI-based backup/restore, `removeTracksFromLibrary`, `verifyIntegrity`).
- **`M01-R02` (`f0cbfea`, `b964f6b`)**: Added `LanDirectProvider.refreshListenAddresses()` + resume reconciliation on Windows; added `NotConnectClient.resolveActiveStreamTarget()`, dynamic `doremi-connect://` & stream URL resolution in `NotPlaybackService`, `1000ms` LAN return probe, `HOST_UNREACHABLE` separation, mDNS `senderIp` preference, active-transport `disconnectHost`, `401/403` `activeConnectHostId` clear, and badge unlatch.
- **`M01-R03` / `M01-R05` (`9c2d1b0`)**: Added `WAKE_MODE_NETWORK`, `POST_NOTIFICATIONS` request, `onPause` + 5s throttled `saveSessionRestore`, Fisher–Yates `shuffleDeck`, and `connectShuffleGeneration` race guard.
- **`M01-R04` (`3d67fcd`, `cb9c434`)**: Implemented hardened `trackWaveform` endpoint on Windows (`8s` timeout, `headersSent` guard, `256`-file/`8 MiB` LRU cache, zero hardcoded paths) and audio-reactive `mini-player-live-waveform` on Android.
- **`M01-R06` (`6deb75c`)**: Fixed `QrScanActivity` disconnect/preview error exits and landscape Focus Vinyl timestamp rim clearance (`rt = r + 24`).
- **`M01-R07` (`db76bf4`, `c77bc5c`)**: Implemented `src/shared/contracts/feature-gates.ts` (`remoteInternet`, `googleDrive`, `recap`) across IPC, `HostService`, and `android-api-shim.ts`; updated `THIRD_PARTY_NOTICES.md` and `electron-builder.yml` (`@mgz-dev/alac/NOTICE`).
- **`M01-R08`..`M01-R10`**: Passed all Windows (`507` tests: `496 pass, 0 fail, 11 skipped`), Rust (`cargo test --locked --workspace`), and Android (`88/88` TS tests, Gradle unit tests, `assembleDebug`) regressions; built isolated packaged references; verified `NOT_Phone_QA` emulator; confirmed Windows Stable `v1.2.0` & live `library.db` (`80F939B3...1BC91`) untouched.
