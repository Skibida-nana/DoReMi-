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

---

## M02 Update (2026-12-26 · `feature/not-2.0-tauri-poc`)
- **`NT2-0002` (`RESOLVED_IN_M02`)**: Installed pinned `@tauri-apps/cli@2.13.1` + `nsis-3.13` inside isolated `tauri-poc/`; built standalone `not-2-m02-poc.exe` (`16.15 MiB`) & NSIS `NOT-2.0-M02-POC-x64-setup.exe` (`6.29 MiB`).
- **`M02-DB-001` (`RESOLVED_FORENSICALLY`)**: Verified read-only logical diff of `%APPDATA%\Lossless Player\library.db` vs M00 backup — `0` user music/playlist/favorite/history loss; SHA-256 drift came from M01-R11 test leak applying additive v14 + 2 `NOT_Phone_QA_R11` rows. Enforced hard preflight guard (`isolation.rs`, exit `91`).
- **`M02-AUDIO-001` (`OPEN_FOR_M03`)**: `not-audio` currently enables Symphonia `flac/alac/wav/isomp4/pcm`; enable lossy decoders (`mp3/aac/ogg/vorbis/opus`) in M03 for full local format parity. Also fixed `output.rs:158` `std::process::abort()` hazard in `not-windows-audio`.
- **`M02-UPD-001` (`OWNER_DECISION_M09`)**: Stock `tauri-plugin-updater` provides Ed25519 signed full NSIS updates (`~8–12 MiB` projected) without built-in `.blockmap` deltas (`ADR-007`).
- **`M02-UI-P0` (`LOGGED_FOR_M06`)**: UI Audit across 36 real screenshots logged P0 defects to fix in M06: Android Now Playing Light Mode contrast + fallback artwork purple blob, Windows Orbital error banner collision, Android landscape Home MiniPlayer overlap, Windows dark MiniPlayer bleed-through, Android Library 6-row chrome bloat + mixed VI/EN i18n, and duplicate global `keydown` handler in `App.tsx`.
- **Carried Physical Pending (`STG0-16`)**: Physical USB DAC (Exclusive 192/384 kHz) & Honor X9e Pro (Wi-Fi mDNS, QR camera, DHCP swap, 2h soak, 24h reconnect) remain pending physical UAT.

---

## M03 Update (2026-12-27 · `feature/not-2.0-m03-native-runtime`)
- **`M02-AUDIO-001` (`RESOLVED_IN_M03`)**: Enabled all 7 protected codecs (`FLAC`, `ALAC`, `WAV PCM`, `MP3`, `AAC`, `OGG Vorbis`, `Opus` via `rusty-opus 1.2.3`) in `not-audio` with zero runtime FFmpeg; verified 3/3 suites in `m03_codec_matrix.rs`.
- **`M03-COM-001` (`RESOLVED_IN_M03`)**: Fixed COM `Apartment(bool)` in `not-windows-audio/src/endpoint.rs` to call `CoUninitialize()` only when `CoInitializeEx()` succeeded (`S_OK`), preventing STA corruption on WebView2 threads.
- **`M03-VIS-001` (`RESOLVED_IN_M03`)**: Fixed Sev0 missing right-chord/right-region parent containers for `FocusMinimalLyrics` (`focus-group-lyrics`) and `OrbitalMinimalLyrics` (`orbital-lyrics-panel`) in `tauri-m03/src/App.tsx`; re-verified **13/13 PASS** on real WebView2 screenshots.
- **`M03-VIS-002` (`LOGGED_FOR_M06`, Sev3)**: Non-blocking visual polish items noted by Visual Heritage Auditor: dim `orbital-horizontal` wave behind lower muted Orbital lyrics (`09`), and refine M03 reference header overlap over Focus tonearm shaft (`05`/`07`).
- **Carried Physical / Time Pending (`STG0-16`)**: External USB DAC bit-perfect hardware test, physical Honor X9e Pro UAT, OS `125%/150%` DPI toggle, and 2-hour continuous soak remain `NOT_RUN / PHYSICAL_PENDING`.


---

## M04 Update (2026-12-27 · `feature/not-2.0-m04-storage-library`)
- **`M04-DB-001` (`RESOLVED_IN_M04`)**: Eliminated `better-sqlite3` from Tauri runtime via `not-storage` (`rusqlite 0.32` + Online Backup API). Negative isolation test targeting `%APPDATA%\Lossless Player` aborts pre-open with `exit 91`; production DB SHA-256 (`DEDD2B33B47588B57135AED932D2DAD3A68CF8DD7323182019B1000B9C26CC19`) untouched.
- **`M04-QUEUE-001` (`RESOLVED_IN_M04`)**: Resolved historical Search single-track playback stop by routing Search, Play Next (LIFO), Shuffle/Repeat, SMTC Next/Prev, Media Keys, and `NỐT Mini` through the single Rust `QueueAuthority -> PlaybackEngine` pipeline.
- **Carried Physical / Time Pending (`STG0-16`)**: External USB DAC Exclusive hardware UAT, physical Honor X9e Pro UAT, OS `125%/150%` DPI toggle, and 2-hour continuous playback soak remain `NOT_RUN / PHYSICAL_PENDING`.


---

## M04-R20 Update (2026-12-27 · `fix/not-2.0-m04-r20-stable-ui-parity`)
- **`M04-R20-UI-001` (`RESOLVED_IN_R20`)**: Removed synthetic QA shell (`tauri-m04/src/App.tsx`, `M04EditorialGallery.tsx`, `M04LibraryView.tsx`, `tauri-player-store-shim.ts`) and restored unmodified Stable v1.2.0 `src/renderer/src/app/App.tsx` backed by complete `LosslessDesktopApi`.
- **`M04-R20-WHITEBOX-001` (`RESOLVED_IN_R20`)**: Fixed top-left white rectangle artifact by adding `.transparent(true).shadow(false)` + bottom-right positioning to `mini-player` in `m03.rs`, `backgroundColor: "#080A0F"` on `main`, and `shell_set_window_theme`.
- **`M04-R20-MEDIA-001` (`RESOLVED_IN_R20`)**: Fixed `lossless-media://localhost/` URI scheme routing in `lib.rs` so real album artwork, `Chill` 2×2 collage, `NỐT Mini` cover, and adaptive Liquid Glass backdrops render cleanly.
- **`M04-R20-ALAC-AUTOPLAY` (`OPEN_FOR_M05_QA`)**: In automated `--migrate-m00 --url-query=...&autoplay=1` visual smoke captures, `(bé)` (ALAC) triggered `ERR_ALAC_DECODE` toast when `HTMLAudioElement` was reached before native mode lock; interactive native Rust playback (`not-audio` + `not-windows-audio`) remains verified PASS in workspace tests.


## M05 Update (2026-12-27 · `feature/not-2.0-m05-rust-host-client`)
- **`M04-R20-ALAC-AUTOPLAY` (`RESOLVED_IN_M05`):** Resolved ES module import hoisting in `tauri-m04/src/main.tsx` and `MiniPlayerRoot.tsx` using `bootstrap-tauri-api.ts`, initialized native audio immediately at boot, and enabled all 7 Rust codecs in `isNativeCandidateCodec` under Tauri. Verified `0` `ERR_ALAC_DECODE` in live packaged M05 WebView2 (`m05-alac-verification.json`).
- **`M05-TLS-IPSAN-001` (`RESOLVED_IN_M05`):** Added `SanType::IpAddress` (`127.0.0.1`, `10.0.2.2`, and detected LAN IPv4s) to `not-connect/src/identity.rs` so Android's `HttpsURLConnection` hostname verifier accepts LAN/loopback IPs without relaxing TLS pinning.
- **`M05-PHYSICAL-UAT-001` (`OPEN_PHYSICAL_PENDING`):** Physical Honor X9e Pro LAN mDNS, streaming, Wi-Fi/4G switch, and 24-hour real-time elapsed reconnect require physical hardware (`NOT_2_0_M05_PHYSICAL_UAT_CHECKLIST.md`).


## M05-HOTFIX-01 Update (2026-12-28 · `fix/not-2.0-m05-hotfix01-connect-reliability` / `fix/not-2.0-m05-hotfix01-android-connect`)
- **`M05-HOTFIX01-TLS-001` (`RESOLVED_TECHNICAL_PHYSICAL_PENDING`):** Fixed `Hostname 192.168.0.103 not verified` caused by static frozen SANs (`192.168.0.100`) and missing `doremi.local` DNS SAN in `not-connect/src/identity.rs`. Added DER X.509 inspector, keypair-preserving cert renewal (`365d`), atomic `Arc<RwLock<TlsAcceptor>>` hot-reload, Win32 `NotifyUnicastIpAddressChange`/`NotifyIpInterfaceChange` + sleep/resume watcher (`network_watcher.rs`), Windows SDDL owner-only ACLs, `doremi-pair` v1 QR payload, and Android-compatible mDNS TXT keys (`id`, `addr`, `name`, `port`, `mode`, `fp`).
- **`M05-HOTFIX01-ANDROID-001` (`RESOLVED_TECHNICAL_PHYSICAL_PENDING`):** Hardened `NotConnectClient.kt`, `NotPlaybackService.kt`, `android-api-shim.ts`, `connect-store.ts`, and `connect-state-machine.ts` for `lan-direct` rediscovery, strict `PIN_MISMATCH`/`TLS_ERROR`/`DEVICE_REVOKED`/`AUTHENTICATION_EXPIRED` error classification, mid-stream IP-change recovery, and single-flight reconnect debounce.
- **`M05-R12-RESIDUALS` (`RESOLVED_VERIFIED`):** Fixed `capture-visual-and-alac.mjs` (`6/6` `ready: true`, `06-server-host-running.png` confirmed `route: "server"`, `0` `ERR_ALAC_DECODE`), verified `m05-hotfix01-alac-and-connect-parity.test.ts` (`4/4`), and reconciled final SHA-256 hashes (`DE6DA3DF...`, `BF0CCF00...`, `970CAF4A...`).
- **`M05-PHYSICAL-UAT-001` (`OPEN_PHYSICAL_PENDING`):** Physical Honor X9e Pro checklist (`NET-01`..`NET-18`) awaits Product Owner verification (`docs/not-2.0/m05-hotfix01/NOT_M05_HOTFIX01_PHYSICAL_UAT_CHECKLIST.md`).
