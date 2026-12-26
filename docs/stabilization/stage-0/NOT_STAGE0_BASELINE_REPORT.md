# NỐT — STAGE 0 BASELINE AUDIT REPORT

- **Directive:** `FEATURE_FREEZE_ACTIVE — STABILIZATION_MODE`
- **Audit Date:** 2026-12-26
- **Plan Reference Note:** `NOT_DEVELOPMENT_PLAN_v0.3.md` and `NOT_TECHNICAL_ACCEPTANCE_APPENDIX_v0.3.md` were **not found** in either `G:\Source code DoReMi` or `G:\NOT-Android-Phone`. This audit was executed directly against the Stage 0 directive and the repositories' existing contract documents (`NOT_PROTECTED_FEATURE_CONTRACT.md`, `NOT_CROSS_PLATFORM_INTEGRATION_CONTRACT.md`, `DOREMI_PLAYBACK_BEHAVIOR_CONTRACT.md`, `DOREMI_LIBRARY_EXPERIENCE_CONTRACT.md`).

---

## 1. Windows Baseline (`G:\Source code DoReMi`)

- **Active Branch & HEAD:** `feat/windows-host-v2.0-cross-platform` @ `d6fd3fbfba25b29aa405d2329cd2b4c831f22c9a` (synced with `origin/feat/windows-host-v2.0-cross-platform`).
- **Uncommitted Working Tree (5 files):** `src/main/services/connect/host-service.ts`, `src/shared/types/connect.ts`, `tests/windows-host-v2-cross-platform.test.ts`, `.ai-context/CURRENT_STATE.md`, `.ai-context/NEXT_TASK.md`.
- **Remote:** `origin = https://github.com/Skibida-nana/DoReMi-.git`.
- **Active Worktrees:**
  - `G:\Source code DoReMi` (`d6fd3fb`, `feat/windows-host-v2.0-cross-platform`)
  - `G:\NOT_WINDOWS_V1.2.0_ECU` (`ab1f5fb`, `feature/not-v1.2.0-ecu`, dirty)
  - `G:\NOT_WINDOWS_V1.2.0_UNIFIED` (`c25de13`, `feature/not-v1.2.0-unified`, dirty)
- **Legacy / Unused Branches:** `main` (`b5f3cb7`, 26 behind `origin/main` `b28ebf8`), `backup/pre-*`, `feature/nve-now-playing-redesign` (`f44049f`), `feature/nrc-windows-native-core` (`ab1f5fb`), `feature/phase-6.5-resource-power-management` (`ef3d4b3`), cancelled `feature/not-immersive-playback-2.0` (`2f2b9dd`, 1 ahead of `origin` `c8bcf45`).
- **Package / Runtime:** `lossless-player` (`package.json` `version: "1.0.0"`), Electron `45.4.1`, Rust/Cargo `1.100.1`.

### Windows v1.2.0 Stable Protection & Backup Status
- **Stable Commit / Tag:** `release/windows-v1.2.0` @ `daf090173104ec2b513994eafcfd6d4a78d41f42` (`tag: v1.2.0`). Historical record: Product Owner UAT `39/39 PASS` (`UNSIGNED_BUILD`).
- **Artifact SHA-256 Verification (`release/v1.2.0/`):** **8/8 core artifacts MATCH** `SHA256SUMS.txt`:
  - `NOT-1.2.0-x64-setup.exe`: `a5815cc8671e7c4c92a713240de5ae54b78142c175e5069588239844a2492b10`
  - `NOT-1.2.0-x64-portable.exe`: `18fdfd5a88b47291b9e9cb8eb4cfc1bac776da8a55e8009079ba60638af6cf1a`
  - `win-unpacked/NOT.exe`: `e32ce88968c3c83ef9b1b4173a8b9ceaf1543d9a8a4679d79b13397f450b552e`
  - `win-unpacked/resources/app.asar`: `4e9792f802806487c646202a896663eb1b1b532990133feb3c6e5fb18ec03f3a`
  - `win-unpacked/resources/nrc04/addon.node`: `19457c867fcd2c2de1d0763f6c81afa93cf6ef61d11247454e9a336a548bc83d`
  - *(Note: `Launch-NOT-FINAL-UAT.cmd` is absent from promoted `release/v1.2.0/`; `build-provenance.json` references `c25de13`.)*
- **Windows Host v2.0 Candidate (`release/windows-host-v2-uat/`):** Version `1.3.0-hostv2.1`, `NOT-Host-v2-UAT.exe` (`1A3D471318729DB8080E9D8E795295CFA959BDC116C1153ECD3CFF2C07A3EDC7`), **5/5 SHA-256 MATCH**. **Warning:** Packaged from `feat/windows-host-v2.0-cross-platform` containing cancelled IPX 2.0 UI (`c8bcf45`). Isolated profile `%APPDATA%\NOT-Host-v2-UAT` (`11,197,363` B) verified via `--host-v2-uat` & `user-data-path.ts`.
- **Stage 0 Safe Backup:** Live `%APPDATA%\Lossless Player` (`244,286,866` B) safely backed up (with zero `NOT*` processes running) to `backups/stage0-stable-v1.2.0-backup-20261226/` (`BACKUP_MANIFEST.json`, `library.db` SHA-256 `80f939b38d0e8db777cd4b18191b20687726c6a897e5f0321ccfbe6fa0f1bc91` **MATCH 100%**, `session-restore.v1.json` SHA-256 `c7b30c30a2e7b39e0751b76ff40e8d17bdabc22819eca6a12aa797f5494de21d` **MATCH 100%**). `backups/r19-final-stabilization-checkpoint/` untouched.

---

## 2. Android Baseline (`G:\NOT-Android-Phone`)

- **Active Branch & HEAD:** `feat/android-phone-v1.0.0` @ `daf0901` with **111 uncommitted/untracked entries** (entire RC1..RC14-hotfix.2 source uncommitted).
- **Remote:** `origin = G:\Source code DoReMi` (local path, not GitHub).
- **Gradle Config (`android/app/build.gradle.kts`):** `applicationId = "com.losslessplayer.android"`, `versionName = "1.0.0-rc.14-hotfix.2"`, `versionCode = 10116`, `compileSdk = 35`, `minSdk = 26`, `targetSdk = 35`, Media3 `1.5.1`, ZXing `3.5.3`, Java/Kotlin `17`, ABIs `arm64-v8a` + `armeabi-v7a`.
- **Latest APK:** `release/android-phone/rc14-hotfix-02/NOT-Android-Phone-1.0.0-rc.14-hotfix.2.apk` (`10,130,716` B, SHA-256 `D20E3BE2F53961727906F8E605225B9D571EC0AB20F6B04CA7B984B70852C400`, timestamp `2026-12-25 16:36:48` matches source `16:30–16:34`).

---

## 3. Build Environment & Live Stage 0 Test Results

- **Toolchain:** Node `v26.13.1`, npm `11.20.0`, Electron `45.4.1`, Rust/Cargo `1.100.1`, Java `17.0.21`, Android SDK `D:\DEV_STORAGE\Android\SDK`, FFmpeg `9.1` (`D:\ffmpeg-2026-11-23-git-05c674c913-full_build\bin\ffmpeg.exe`), Codex CLI `0.172.0`.
- **Devices:** AVDs `NOT_Phone_QA` & `not_tv_api36`; **0 physical ADB devices attached** (Honor X9e Pro not connected).

| Check / Suite | Platform | Result | Details |
|---|---|---|---|
| `npm run lint` (`tsc --noEmit`) | Windows | `PASS` | 0 errors |
| `npm run codecs:verify` | Windows | `PASS` | `manifest.json` only (0 bundled binaries) |
| `npm run docs:sync -- --check` | Windows | `PASS` | `USER_GUIDE.md` synced |
| `npm run smoke:electron` | Windows | `PASS` | `packaged=false, electron=45.4.1` |
| `verify-packaged-host-v2.mjs` | Windows | `PASS` | `app.asar`, `better-sqlite3` ABI, v14 migration + rollback, `addon.node` Analyzer 44.1 kHz FLAC |
| Targeted Windows Tests (Connect/Security/Parity/Backup/IUR/Analyzer) | Windows | `PASS` | **25/25 PASS** |
| Full Node Suite (`DOREMI_REAL_FFMPEG_DIR=... npm test`) | Windows | `PASS` | **491 PASS / 0 FAIL / 14 SKIP** (`505 total`, `39.4s`) |
| Full Electron Suite (`DOREMI_REAL_FFMPEG_DIR=... npm run test:electron`) | Windows | `PASS` | **491 PASS / 0 FAIL / 14 SKIP** (`505 total`, `23.3s`) |
| Rust Native Workspace (`cargo test --locked --workspace`) | Windows | `PASS` | `0` failed (`1` ignored synthetic fixture test) |
| `npx tsc --noEmit` | Android | `PASS` | 0 errors |
| `./gradlew.bat testDebugUnitTest --no-daemon` | Android | `PASS` | `BUILD SUCCESSFUL in 12s` |
| Android TS Regression Suites (`18` files) | Android | `FAIL` | **77 PASS / 1 FAIL** (`tests/android-aph-regression.test.ts:127` `mini-player-live-waveform`) |
| Honor X9e Pro Physical UAT (24h, DHCP, 4G/5G, 60-min soak, Autoplay UI) | Physical | `NOT_RUN` / `BLOCKED` | Honor X9e Pro not attached via ADB |
| Windows Hardware DAC / WASAPI Exclusive | Physical | `NOT_RUN` | Hardware DAC not verified |

### Independent Codex Audits (Read-Only)
- **Codex Audit A (Windows, session `01a2b151-70b6-7c20-ab71-7aa056dde55a`):** Confirmed branch merge-bases & 0 code-file overlap with IPX `c8bcf45`, confirmed hardcoded FFmpeg path, late waveform response race (`sendJson` vs 12s timeout), unbounded `waveform-cache`, stale LAN mDNS IP on DHCP change, v14 backup incompatibility with Stable `v1.2.0` (qualified live DB loop), Host restart QA false-PASS risk, and Protected R19 merge risk.
- **Codex Audit B (Android, session `01a2b151-70c7-7790-a8e8-d4c48cc8fd5c`):** Confirmed all 6 audited defects (`connect-store.ts`/`android-api-shim.ts`, `NotPlaybackService` wake mode & stale queue URL, `NotConnectClient` disconnect/timeouts/masking/mDNS, `NotLibraryDatabase` FK/backup/missing removal, `AndroidPlaybackCoordinator` shuffle/transitions/session restore, and `android-aph-regression.test.ts:127` failure).

---

## 4. Feature Scope Audit (Section 10) & Safe-Disable Entry Points

| Feature | Classification | Safe-Disable Entry Points (Beyond UI Hiding) |
|---|---|---|
| Core Local Playback & ALAC WASM | `WORKING_PROTECTED` | Protected (`audio-engine.ts`, `audio-protocol.ts`, `alac-decoder.ts`, `NotPlaybackService.kt`) |
| Local Library, SQLite, Lyrics, Playlists, Backup | `WORKING_PROTECTED` | Protected (`migrations.ts`, `library-service.ts`, `NotLibraryDatabase.kt` needs `STG0-05` fix) |
| Personalization (Themes, Editorial Gallery, MiniPlayer) | `WORKING_PROTECTED` | Protected (`HomePage.tsx`, `MiniPlayer.tsx`, `theme-presets.ts`) |
| NỐT Connect LAN & Unified Library | `WORKING_PROTECTED` / `INCOMPLETE` | Active; waveform endpoint needs `STG0-06`; handover/DHCP need `STG0-03`/`04` |
| Auto-Update & What's New (IUR) | `WORKING_PROTECTED` | `UpdateService`, `ControlledNsisUpdater` (`UNSIGNED_BUILD` limitation) |
| Native Rust Audio (WASAPI / Pure Audio) | `WORKING_NEEDS_REGRESSION_TEST` | Opt-in via `nrc15b-stable-entry.js` / `--nrc15b`; Hardware DAC `NOT_RUN` |
| **Remote Internet (Tailscale Funnel)** | `WORKING_NEEDS_REGRESSION_TEST` | UI `ServerPage.tsx`; IPC `connect:host-*-remote*`, `connect:client-*-remote*`; HTTP `POST /api/v1/remote/provision`, `RemoteGatewayService`; `NotConnectClient.remoteProvisionIo` |
| **Google Drive** | `WORKING_NEEDS_REGRESSION_TEST` | UI `GoogleDriveSettingsSection.tsx`; `App.tsx:148` (`cloudStore.initialize()`); `lossless-media://gdrive-*`; 23 `cloud:*` IPCs; Android `oauth2redirect` deep link & `gdrive*` bridge |
| **Recap** | `WORKING_NEEDS_REGRESSION_TEST` | UI `StatisticsPage.tsx` (`viewMode === 'recap'`); 8 `recap:*` IPCs (`RecapService`) |
| **Audio Lab — Analyzer / Converter** | `WORKING_NEEDS_REGRESSION_TEST` / `DEFERRED` | Analyzer: `audio:analyze-*` IPC + `use-track-waveform.ts:59`; Converter: `DEFERRED` (0 `codec:*` IPCs registered) |
| **Signal Path & EQ** | `WORKING_NEEDS_REGRESSION_TEST` / `WORKING_PROTECTED` | `AudioLabPage.tsx`, `QuickEqPopover.tsx`, `audio-dsp.ts`, `NotDspAudioProcessor.kt` |
| **Recommendation** | `WORKING_NEEDS_REGRESSION_TEST` | `HomePage.tsx`, `MixDetailPage.tsx`, `POST /api/v1/playback/{shuffle,recommendations}` |
| **IPX Experimental (`c8bcf45`)** | `WORKING_NEEDS_REGRESSION_TEST` | Active on `feat/windows-host-v2.0-cross-platform` without feature flag; **exclude via Wave 1 branch transplant** |
| Legacy `VinylStoryboardPage` / `nrc14-tauri` | `EXPERIMENTAL_CANCELLED` | Dead/unrouted prototype |

---

## 5. Stage 0 Timebox Accounting (Section 14)

- **Owner Active Time:** ~0.1h (directive + switching Codex review to Antigravity completion)
- **AI Execution Time (Antigravity + Codex A/B + Subagents):** ~0.4h
- **Build / Automated Test Elapsed Time:** ~2.5 min (lint, tsc, codecs:verify, docs:sync, smoke:electron, verify-packaged-host-v2, full Node 39.4s, full Electron 23.3s, Cargo 4.3s, Gradle 12s, Android TS 5.8s)
- **Blocking / Waiting Time:** Honor X9e Pro Physical UAT & Hardware DAC pending (`BLOCKED` until physical device connected)
