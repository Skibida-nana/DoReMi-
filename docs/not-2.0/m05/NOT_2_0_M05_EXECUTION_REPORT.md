# NỐT 2.0 — M05 Execution Report

**Gate:** `G05` (`M05_TECHNICAL_PASS_PHYSICAL_PENDING`)  
**Branch:** `feature/not-2.0-m05-rust-host-client`  
**Windows Packaged Binary:** `qa/packaged/not-2.0-m05-ecosystem-reference/windows/not-2-m05-ecosystem.exe` (`SHA-256: B611B3434FC011317CB9401E79D0FCDE174E836112A5EDF39CE011042A4847B1`)  
**Windows NSIS Installer:** `qa/packaged/not-2.0-m05-ecosystem-reference/windows/NOT-2.0-M05-Ecosystem-x64-setup.exe` (`SHA-256: EAFC1D0BB9E847B868BE25500E13FFDAA6FB302ADF4D40E973FC96321F3BCBEA`, 7.85 MiB)  
**Android APK (Unmodified M01-R11):** `qa/packaged/not-2.0-m05-ecosystem-reference/android/not-android-m01-reference-debug.apk` (`SHA-256: B6AF6DA76A9028E828D507664F4A095662BB7C83BE4C0FC8F021A341B044F429`, `G:\NOT-Android-Phone` HEAD `637f740299bfe7c158b9f8958e4cd8f22403fc29`)

## 1. Summary of Completed Work
1. **Preflight & Heritage Lock (`M05-R00`):** Verified all 8 baseline SHA-256 hashes & Android `637f740` intact; recorded `M04-R20 OWNER VISUAL UAT: 12 PASS / 0 FAIL / 0 NOT_RUN` in `docs/not-2.0/NOT_2_0_DESIGN_HERITAGE_LOCK.md`.
2. **ALAC Pre-Flight Blocker (`M05-R01`):** Resolved `ERR_ALAC_DECODE` by creating `tauri-m04/src/bootstrap-tauri-api.ts` (imported on line 1 of `main.tsx` and `MiniPlayerRoot.tsx`), initializing native audio immediately on boot, and enabling all 7 Symphonia-backed codecs (`FLAC`, `ALAC`, `WAV`, `MP3`, `AAC/M4A`, `OGG/Vorbis`, `Opus`) in `isNativeCandidateCodec` when running in Tauri WebView.
3. **Pure-Rust `not-connect` Crate (`M05-R02`..`R12`):** Implemented TLS 1.2+ (ECDSA P-256 + IP SANs), SPKI SHA-256 pinning, persistent Host/Client identity (`clientInstallationId` dedup), One-Time Invite & Manual Approval (`202` pending + poll), `429` rate-limiting, `60s` token rotation grace, fail-closed `403` revoke + active-stream abort, `_doremi._tcp.local.` mDNS, chunked `200`/`206`/`416` streaming, `StorageCatalogProvider` backed by `not-storage`, `not-audio` waveform + 256-entry LRU, and independent Host Shuffle.
4. **Tauri M05 Integration & Packaging (`M05-R15`, `M05-R23`):** Added `tauri-m04/src-tauri/src/m05.rs`, `tauri-m04/src/api/tauri-connect-bridge.ts`, `--headless-host` / `--auto-start-host` CLI flags, isolated `com.notmusic.m05` / `NOT-2.0-M05` profile (`exit 91` guard), and packaged the release binary & NSIS setup.
5. **Verification & Evidence:**
   - `cargo test --manifest-path native\Cargo.toml --workspace`: PASS (all crates including `not-connect` 2/2 integration tests).
   - `cargo test --manifest-path tauri-m04\src-tauri\Cargo.toml`: 9/9 PASS.
   - `npm.cmd run lint` & `npx.cmd tsx tests/fix1-protected-parity.test.ts`: PASS (4/4).
   - `scripts/m05/run-m05-emulator-e2e.mjs` on `NOT_Phone_QA` + unmodified M01-R11 APK: PASS (`docs/not-2.0/m05/evidence/m05-emulator-e2e.json`).
   - Android Gradle `gradlew.bat testDebugUnitTest`: BUILD SUCCESSFUL (`docs/not-2.0/m05/evidence/android-unit-tests.log`).
   - `scripts/m05/run-m05-benchmark-and-audit.mjs`: PASS (`isolationGuardExit91Pass: true`, `wanFreezeVerified: true`, Host idle RSS 19.65 MB, active RSS 20.59 MB, loopback streaming 39.41 MB/s).

## 2. Physical Pending Items
- Physical Honor X9e Pro LAN pairing/streaming/reconnect, 2-device physical LAN mDNS discovery, and 24-hour real-time elapsed reconnect remain `NOT_RUN / PHYSICAL_PENDING` (no physical Android device attached on ADB).
