# NỐT 2.0 — CONSOLIDATED ISSUE LEDGER (M00)

- **Nguồn:** `NOT_STAGE0_ISSUE_LEDGER.md` (`STG0-01`..`STG0-16`) + xác minh thực tế M00 trên `990af83` (Windows) và `9e097bd` (Android).

| ID | Mức độ | Trạng thái M00 | Bằng chứng xác minh M00 | Phiên phụ trách | Regression Test mục tiêu |
|---|---|---|---|---|---|
| **STG0-01** | Sev1 | `RESOLVED_ON_CLEAN_BRANCH` | `fix/windows-host-v2-clean-baseline` (`990af83`) tách từ `1f62719`, 0 dòng diff `src/renderer/`, 0 IPX | M00 / M06 | `tests/fix1-protected-parity.test.ts` |
| **STG0-02** | Sev1 | `RESOLVED_LOCAL_CHECKPOINT` | Android commit `9e097bd` + tag `checkpoint/android-rc14-hotfix2-wave1`; lưu ý `origin` vẫn trỏ local `G:\Source code DoReMi` | M00 / M05 | `git status --short` clean |
| **STG0-03** | Sev1 | `OPEN` | `player-store.ts:302` bake URL tĩnh vào Media3 `QueueTrack.uri`; `android-api-shim.ts` thiếu `handoverSignal` | M01 / M05 | Queue dynamic resolve + handover test |
| **STG0-04** | Sev1 | `OPEN` | `lan-direct-provider.ts` cache `listenAddresses`; `NotConnectClient.kt` ưu tiên mDNS TXT `addr` hơn `senderIp` | M01 / M05 | Live DHCP IP change + subnet fallback |
| **STG0-05** | Sev1 | `OPEN` | `NotLibraryDatabase.kt` bật FK `playlist_tracks -> tracks(id)` chặn bài remote; chưa có `removeTracksFromLibrary` | M01 / M04 / M07 | Gradle `NotLibraryDatabase` unit tests |
| **STG0-06** | Sev1 | `DEFERRED_TO_M01_WIP` | WIP `trackWaveform` giữ ở `checkpoint/windows-host-v2-wip-20261226` (`ea6c4c8`); bản gốc có hardcode `D:\ffmpeg`, thiếu `headersSent` guard & LRU cap | M01 / M03 / M05 | `windows-host-v2-cross-platform.test.ts` |
| **STG0-07** | Sev1 | `OPEN` | `NotConnectClient.kt` disconnect bỏ qua `remoteBaseUrl`, probe 5s+6s, báo sai `REMOTE_NOT_AUTHORIZED_OR_DISABLED`, badge UI latch | M01 / M05 | Android Kotlin + TS connect state tests |
| **STG0-08** | Sev1 | `OPEN` | `NotPlaybackService.kt` thiếu `setWakeMode(WAKE_MODE_NETWORK)`, thiếu runtime `POST_NOTIFICATIONS`, không lưu position định kỳ trong ticker/`onPause` | M01 / M05 | Android lock-screen soak + position restore |
| **STG0-09** | Sev1 | `OPEN` | Thiếu MPL-2.0 (`symphonia`), `encoding_rs`, `@mgz-dev/alac/NOTICE`, Android `THIRD_PARTY_NOTICES.md` cũ, `public/assets/aistudio/` `REVIEW_REQUIRED` | M01 / M09 | `codecs:verify` + SBOM check |
| **STG0-10** | Sev2 | `OPEN` | Fallback `connect-store.ts:61` mất `/doremi-connect` nếu `endpointUrl` rỗng; `autoStart` Host chưa nối, Remote Gateway boot `DISABLED` | M01 / M05 / M09 | `android-rc14-hotfix02-regressions.test.ts` |
| **STG0-11** | Sev2 | `OPEN` | `run-real-cross-platform-qa.mjs:410` gọi lại `connectEnrollWithHost` sau restart Host thay vì silent token reconnect | M01 / M05 / M10 | Silent reconnect test |
| **STG0-12** | Sev2 | `FAIL_REPRODUCED` | Wave 1 xác nhận `tests/android-aph-regression.test.ts:127` FAIL (`mini-player-live-waveform` thiếu trong `MiniPlayer.tsx`) | M01 / M06 | `tests/android-aph-regression.test.ts` |
| **STG0-13** | Sev2 | `OPEN` | `AndroidPlaybackCoordinator` random shuffle không theo deck; `ui-store` thiếu guard; `QrScanActivity` thiếu `finishWithError` | M01 / M05 / M06 | Fisher-Yates + QR error + landscape layout |
| **STG0-14** | Sev2 | `OPEN` | Chưa có capability/freeze gate tập trung ở IPC/HTTP/deep-link cho WAN, Google Drive, Recap | M01 / M07 / M09 | Capability negative gate tests |
| **STG0-15** | Sev3 | `MITIGATED_ISOLATED` | SQLite v14 forward-only tách profile `%APPDATA%\NOT-Host-v2-UAT`; rollback về v1.2.0 dùng backup v13 | M00 / M04 / M09 | `phase73-backup-safety.test.ts` |
| **STG0-16** | Sev1 | `BLOCKED_PHYSICAL` | Honor X9e Pro & Hardware DAC chưa gắn trong M00 (`0` thiết bị ADB) | M05 / M08 / M10 | Combined Physical UAT |
| **NT2-0001** | Sev3 | `OPEN` | `docs/release/NOT_PROTECTED_FEATURE_CONTRACT.md` chỉ nằm trên `c8bcf45` (IPX) chứ chưa có bản sạch trên `fix/windows-host-v2-clean-baseline` | M01 | Khôi phục bản sạch vào `docs/release/` |
| **NT2-0002** | Sev2 | `OPEN` | Chưa có `cargo-tauri` cài sẵn; thư mục `G:\Source%20code%20DoReMi` thừa cần dọn/kiểm tra an toàn | M00 / M02 | `cargo tauri --version` ở M02 |

---

## M01 Update (2026-12-26)
- `STG0-01`, `STG0-02`: `PROTECTED_INTACT` (`release/v1.2.0/`, `library.db` `80F939B3...1BC91`, Android `9e097bd` intact).
- `STG0-03`, `STG0-04`, `STG0-05`, `STG0-06`, `STG0-07`, `STG0-08`, `STG0-10`, `STG0-11`, `STG0-13`, `STG0-15`: `FIXED_AUTOMATED` on M01 branches (`NOT_2_0_M01_LEGACY_FIX_LEDGER.md`); physical Honor/DAC/24h checks await Owner UAT (`M01_PARTIAL_PHYSICAL_BLOCKERS`).
- `STG0-12`, `STG0-14`: `FIXED_VERIFIED` (`android-aph-regression.test.ts` 6/6 PASS; `m01-feature-gates.test.ts` PASS).
- `STG0-09`: `PARTIAL_COMPLIANCE` (`THIRD_PARTY_NOTICES.md` + `@mgz-dev/alac/NOTICE` packaged; `public/assets/aistudio/` remains `REVIEW_REQUIRED`).
- `STG0-16`: `PARTIAL_PHYSICAL_BLOCKERS` (`NOT_Phone_QA` emulator PASS; 0 physical Honor/DAC attached).

---

## M01-R11 Update (2026-12-26)
- **`M01-R11-PKG-001` — Missing Transitive Runtime Dependency (`FIXED_VERIFIED`)**:
  - **Root Cause**: Temporary comparison worktree `G:\tmp-not-990af83` used an NTFS directory junction (`mklink /J`) to `node_modules`, causing `electron-builder` v26's dependency walker to fail on `@undefined` transitive paths and omit `dijkstrajs` + `pngjs` from `r11-temp-990af83\win-unpacked\resources\app.asar` (`nm_count = 16`).
  - **Affected Artifact**: `qa/packaged/r11-temp-990af83/win-unpacked/NOT.exe` (temporary `990af83` comparison build only; **M01 Reference** `qa/packaged/not-2.0-m01-reference/windows/win-unpacked/resources/app.asar` verified intact with `nm_count = 65` including `dijkstrajs` + `pngjs` + `qrcode`).
  - **Resolution**: Removed junction, ran clean `npm install` + `npm run build` + `electron-builder --win --dir` (`docs/not-2.0/logs/m01-r11/build-990af83.log`), verified `nm_count = 65`, `smoke-electron.mjs` `exit 0`, and CDP Host+UI launch (`hostState: "STANDBY", port: 48620`). No production build config changes required; temporary comparison artifacts cleaned up after benchmark.
- **Reconciled Totals (`STG0-01..16` + `M01-R11-PKG-001`)**: `2` Protected Baseline (`STG0-01`, `STG0-02`), `13` Technical Fixes Verified (`STG0-03..08`, `STG0-10..15`, `M01-R11-PKG-001`), `1` Compliance Owner Review (`STG0-09`), `1` Physical Hardware Pending (`STG0-16`).
