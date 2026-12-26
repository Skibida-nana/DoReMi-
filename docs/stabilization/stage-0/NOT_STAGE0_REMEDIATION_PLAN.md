# NỐT — STAGE 0 REMEDIATION PLAN

- **Stage:** Stage 0 (`FEATURE_FREEZE_ACTIVE — STABILIZATION_MODE`)
- **Date:** 2026-12-26
- **Priority Order:** **Data Integrity → Playback Reliability → Connection Reliability → UI/UX → Performance → Maintainability**
- **Gate:** **DO NOT START WAVE 1** until Product Owner reviews and approves Stage 0 deliverables (`STAGE_0_COMPLETE — READY_FOR_OWNER_REVIEW`).

---

## Wave Overview & Sequencing

| Wave | Focus | Issues Covered | Est. Effort (h) | Dependencies |
|---|---|---|---:|---|
| **Wave 1** | Clean SCM & Branch Baseline (Transplant Host v2 onto Stable, zero IPX 2.0 UI) | `STG0-01`, `STG0-02`, `STG0-15` | 4h | PO approval of branch strategy |
| **Wave 2** | Data Integrity & Non-Destructive Feature-Freeze Gates | `STG0-05`, `STG0-14` | 9h | Wave 1 |
| **Wave 3** | Connect Reliability, Handover, DHCP IP Recovery & Host Waveform Hardening | `STG0-03`, `STG0-04`, `STG0-06`, `STG0-07`, `STG0-10`, `STG0-11` | 22h | Wave 1, Wave 2 |
| **Wave 4** | Android Playback Core & UI/UX Completion | `STG0-08`, `STG0-12`, `STG0-13` | 9h | Wave 1 |
| **Wave 5** | Rights/Licensing Notices, Asset Cleanup & Consolidated Physical UAT | `STG0-09`, `STG0-16` | 8h | Waves 1–4 + Honor X9e Pro connected |
| **Total** | | **16 Issues (`STG0-01`..`STG0-16`)** | **52h** | |

---

## Wave 1 — SCM & Clean Branch Baseline (`STG0-01`, `STG0-02`, `STG0-15`)

- **Root Cause:** `feat/windows-host-v2.0-cross-platform` (`d6fd3fb`) was branched on top of cancelled `feature/not-immersive-playback-2.0` (`c8bcf45`); `G:\NOT-Android-Phone` has 111 uncommitted files on top of Windows `daf0901` with `origin` pointing to local `G:\Source code DoReMi`.
- **Plain-Language Explanation:** Right now, the Windows Host v2 code is sitting on top of the cancelled IPX 2.0 visual redesign, and the Android code has not been saved into clean Git commits yet. Wave 1 separates Host v2 onto the approved Windows v1.2.0 baseline so the cancelled UI never ships, and snapshots Android into clean Git history.
- **Fix Strategy:**
  1. In `G:\Source code DoReMi`, create a new stabilization branch from `feature/not-v1.2.0-unified-iur` (`1f62719`), cherry-pick `2f2b9dd` (Native Analyzer fix) and `d6fd3fb` (Host v2 core), manually resolve `.ai-context/*`, and apply the remediated waveform endpoint (Wave 3) — **0 files from `c8bcf45`**.
  2. In `G:\NOT-Android-Phone`, commit the current `RC14-hotfix.2` baseline cleanly on a stabilization branch (with PO approval for remote setup).
  3. Keep `%APPDATA%\NOT-Host-v2-UAT` strictly isolated from `%APPDATA%\Lossless Player` (`STG0-15`).
- **Automated Tests:** `npm run lint`, `npm run build`, `tests/fix1-protected-parity.test.ts`, `tests/windows-host-v2-cross-platform.test.ts`, `tests/phase73-backup-safety.test.ts`, `verify-packaged-host-v2.mjs`.
- **Physical UAT:** Verify Windows Host v2 UI matches approved R19/v1.2.0 Focus Vinyl & Orbital (zero Eclipse/IPX 2.0 artifacts).
- **Regression Risk:** Low (0 code-file overlap verified between `c8bcf45` and `2f2b9dd`/`d6fd3fb`).
- **Acceptance Criteria:** Clean branch builds and passes `fix1-protected-parity` + `windows-host-v2-cross-platform`; `release/v1.2.0/` untouched.
- **Rollback:** Delete the new stabilization branch and stay on `v1.2.0` (`daf0901`).

---

## Wave 2 — Data Integrity & Safe Scope Gating (`STG0-05`, `STG0-14`)

- **Root Cause:** Android `playlist_tracks` has a hard `FOREIGN KEY` to local `tracks(id)` blocking remote tracks, backup restore matches playlists by UUID instead of track URI, `removeTracksFromLibrary` is unimplemented on Android, and out-of-scope features (Remote Internet, Google Drive, Recap) lack centralized runtime/IPC/endpoint freeze gates.
- **Plain-Language Explanation:** Saving a remote song into a playlist on Android can fail silently because the database only expects local files, and removing a song from the Android library isn't wired yet. Also, features frozen for the first shared release (like Remote Internet, Google Drive, and Recap) need to be safely switched off at the engine level, not just hidden on screen.
- **Fix Strategy:**
  1. `NotLibraryDatabase.kt`: Add additive storage for remote playlist entries (or migrate `playlist_tracks` without breaking existing local playlists), export/restore playlists using track URIs/canonical keys, and implement `removeTracksFromLibrary` (library-only, never deleting source audio files).
  2. Centralized Feature-Freeze capability flags (`src/shared/contracts/capabilities.ts`, `register-ipc.ts`, `App.tsx`, `MainActivity.kt`, `host-service.ts`) so disabled features reject IPC, HTTP routes, deep links (`oauth2redirect`), and background init (`cloudStore.initialize()`) cleanly without deleting code.
- **Automated Tests:** Gradle `NotLibraryDatabase` unit tests (remote track in playlist, URI backup restore, non-destructive track removal); IPC/HTTP/deep-link gate tests when freeze flags are enabled.
- **Physical UAT:** Add remote + local tracks to an Android playlist, export/restore backup, remove a local track from library and confirm the file stays on phone storage.
- **Regression Risk:** Medium (SQLite schema/backup changes require migration safety tests).
- **Acceptance Criteria:** Zero data loss on existing `not_tv_library.db`; all disabled features return explicit `FEATURE_FROZEN` / disabled state across UI + IPC + HTTP + deep link.
- **Rollback:** Revert database migration/feature-flag commits; restore pre-test profile backup.

---

## Wave 3 — Connect Reliability, Handover & Host Waveform Hardening (`STG0-03`, `STG0-04`, `STG0-06`, `STG0-07`, `STG0-10`, `STG0-11`)

- **Root Cause:** Queued Android Media3 items bake static stream URLs at queue creation; Windows `LanDirectProvider` caches `listenAddresses` across DHCP IP changes; Android mDNS TXT `addr` blocks subnet fallback; `host-service.ts` waveform endpoint hardcodes `D:\ffmpeg...full_build` and lacks `headersSent` guard / LRU cap; `NotConnectClient` has asymmetric `disconnectHost`, 5s return probe, missing revocation cleanup, and misleading LAN-offline error.
- **Plain-Language Explanation:** This is the core fix for connection drops: making the phone automatically re-resolve the PC's current address even mid-playlist, making the PC refresh its IP when Wi-Fi/DHCP changes, fixing disconnect/revocation/status badges, and removing the hardcoded developer FFmpeg path on Windows.
- **Fix Strategy:**
  1. `NotPlaybackService.kt` + `player-store.ts` + `android-api-shim.ts`: Use logical `not-connect://<hostId>/<trackId>` (or dynamic hostId+trackId lookup in `ConnectAwareDataSource.open()`) resolved at stream-open time via `executeWithFailover()`, and emit `handoverSignal` on transport change.
  2. `lan-direct-provider.ts` + `host-service.ts` + `NotConnectClient.kt`: Refresh `os.networkInterfaces()` on system resume/network change; on Android, fall back to `senderIp` and subnet scan if TXT `addr` probe fails.
  3. `host-service.ts`: Remove hardcoded `D:\ffmpeg...full_build` path (use vetted FFmpeg or Native Rust Analyzer), guard `sendJson` with `res.headersSent || res.destroyed`, align FFmpeg timeout `< 10s`, and enforce LRU cap on `waveform-cache/`.
  4. `NotConnectClient.kt` + `android-api-shim.ts` + `MobileConnectClientView.tsx` + `connect-store.ts`: Fix remote `disconnectHost`, clear `activeHost` & emit revocation fields on 401/403, enforce `1000ms` LAN return probe, fix `REMOTE_NOT_AUTHORIZED_OR_DISABLED` masking, preserve `/doremi-connect` in `resolveStreamUrl` fallback, and bind UI badge strictly to `clientSnap.status`.
  5. `run-real-cross-platform-qa.mjs`: Add silent token-reconnect test after Host restart (without re-enrolling).
- **Automated Tests:** `tests/windows-host-v2-cross-platform.test.ts`, `tests/phase63-remote-security.test.ts`, Android `Rc14Hotfix02` & Connect failover unit tests, `run-real-cross-platform-qa.mjs` silent reconnect.
- **Physical UAT:** Live DHCP IP change on running Host, Wi-Fi ↔ 4G/5G handover mid-track (if Remote enabled for QA), Host restart silent reconnect, Device Revoke, and Next-Day 24h reconnect on Honor X9e Pro.
- **Regression Risk:** Medium-High (touches active Connect & Media3 DataSource path; requires full Combo A/B/C re-verification).
- **Acceptance Criteria:** All 12 Connect bugs & 5 recovery scenarios pass automated + physical UAT; zero `ERR_HTTP_HEADERS_SENT` or hardcoded dev paths.
- **Rollback:** Revert Wave 3 commits; `v1.2.0` Stable remains unaffected.

---

## Wave 4 — Android Playback Core & UI/UX Completion (`STG0-08`, `STG0-12`, `STG0-13`)

- **Root Cause:** `NotPlaybackService` lacks `setWakeMode` and runtime `POST_NOTIFICATIONS` request; `AndroidPlaybackCoordinator` uses non-deck random shuffle and only saves session position on state-change events; `MiniPlayer` vs `android-aph-regression.test.ts` drifted; `QrScanActivity` has silent camera error paths; landscape Focus timestamp sits close to arc.
- **Plain-Language Explanation:** Keeps music playing reliably when the phone screen is locked, remembers the exact playback position if the app is closed, makes shuffle play every song before repeating, ensures QR camera errors don't hang, and cleans up the last test/layout mismatch.
- **Fix Strategy:**
  1. `NotPlaybackService.kt` + `MainActivity.kt` + `AndroidPlaybackCoordinator.kt`: Add `.setWakeMode(C.WAKE_MODE_NETWORK)`, request `POST_NOTIFICATIONS` on Android 13+, throttle-save `session_restore` during playback ticker (~5s) & `onPause()`, and implement Fisher-Yates shuffle deck.
  2. `ui-store.ts`: Add stale-generation guard to `connectHostShuffle`.
  3. `QrScanActivity.kt`: Call `finishWithError` on `onDisconnected` and `createCaptureSession` failure.
  4. `MiniPlayer.tsx` / `tests/android-aph-regression.test.ts` + `mobile-vinyl-geo.ts`: Reconcile MiniPlayer waveform marker and widen landscape `timeRadiusPx` clearance.
- **Automated Tests:** `gradlew testDebugUnitTest`, all `tests/android-*.test.ts` (**100% PASS, 0 FAIL**), emulator stress + screenshot audit.
- **Physical UAT:** 60-min lock-screen FLAC/ALAC soak on Honor X9e Pro, force-stop position restore, landscape Focus visual check.
- **Regression Risk:** Low-Medium.
- **Acceptance Criteria:** `0` failed Android TS/Gradle tests; zero background playback drops during screen-off soak.
- **Rollback:** Revert Wave 4 commits per module.

---

## Wave 5 — Rights, Notices & Pre-Release Compliance (`STG0-09`, `STG0-16`)

- **Root Cause:** `symphonia@0.5.5` (MPL-2.0), `encoding_rs`, `electron-updater`, `@mgz-dev/alac` `NOTICE`, and AndroidX/Media3/ZXing are missing from `THIRD_PARTY_NOTICES.md` / packaged licenses; `public/assets/aistudio/` contains unvetted scratch files; physical hardware UAT is pending.
- **Plain-Language Explanation:** Ensures every open-source library's legal notice (especially MPL-2.0 for the Rust audio decoder) is properly included before sharing the app, removes unused AI Studio scratch files, and completes the final real-device sign-off on Honor X9e Pro + Windows.
- **Fix Strategy:**
  1. Generate full npm, Cargo (`cargo-about`/`cargo-license`), and Gradle dependency notices; update `THIRD_PARTY_NOTICES.md` & `electron-builder.yml` (`resources/licenses/`) on both Windows and Android, including MPL-2.0 source-availability notice for `symphonia`.
  2. Remove `public/assets/aistudio/` (with PO approval).
  3. Execute consolidated Physical UAT on Honor X9e Pro + Windows Host (and Windows DAC if available).
- **Automated Tests:** `npm run codecs:verify`, SBOM license check, `verify-packaged-host-v2.mjs`, full `npm test` & `npm run test:electron`.
- **Physical UAT:** Full Honor X9e Pro + Windows Host UAT sign-off.
- **Regression Risk:** Low.
- **Acceptance Criteria:** All `RISK_IDENTIFIED` license gaps closed; Physical UAT signed off by Product Owner.
- **Rollback:** Restore `public/assets/aistudio/` from git history if needed; keep distribution held until notices pass.
