# NỐT 2.0 — FEATURE TRACEABILITY MATRIX (M00)

- **Nguồn đối chiếu:** `docs/phase-7/DOREMI_FEATURE_INVENTORY.md` (`F01`–`F32`), `docs/stabilization/stage-0/NOT_STAGE0_ISSUE_LEDGER.md` (`STG0-01`..`16`), `fix/windows-host-v2-clean-baseline` (`990af83`), `G:\NOT-Android-Phone` (`9e097bd`).
- **Ghi chú tài liệu thiếu:** `NOT_2_0_UAT_CHECKLIST.md` (76 ca UAT) và `NOT_FEATURE_INVENTORY_20261226.md` **chưa có trong workspace** tại thời điểm M00; bảng dưới đây ánh xạ đầy đủ `F01`–`F32` + `STG0-01`..`16` và đánh dấu `COVERAGE_GAP` những chỗ cần đối chiếu lại khi nhận được file 76 ca UAT.

| ID | Tên chức năng | Windows Status | Android Status | Module / File chính | Evidence / Test ID | Ưu tiên | Hướng NỐT 2.0 | Phiên |
|---|---|---|---|---|---|---|---|---|
| F01 | Home & Editorial Gallery 7 thẻ | `PROTECTED` / `VERIFIED_WORKING` | `VERIFIED_WORKING` | `HomePage.tsx`, `EditorialPlaylistGallery.tsx` | `editorial-typography`, `gallery-motion`, `01-home` | MUST | `KEEP` / `IMPROVE` (Taste/Unslop nhẹ, giữ 7 thẻ) | M06 |
| F02 | Library Browse (Songs/Albums/Artists/Folders) | `VERIFIED_WORKING` | `VERIFIED_WORKING` | `LibraryPage.tsx`, `ui-store.ts`, `NotLibraryDatabase.kt` | `library-service`, `488/488` | MUST | `MIGRATE` sang Rust SQLite paging | M04, M06 |
| F03 | Import / Scan / Watcher | `VERIFIED_WORKING` | `VERIFIED_WORKING` | `library-service.ts`, `NotLibraryScanner.kt` | `metadata-scanner`, `library-service` | MUST | `MIGRATE` Rust scanner + watch | M04 |
| F04 | Missing File, Relink, Exclusions | `VERIFIED_WORKING` | `KNOWN_FAIL` (`STG0-05` no remove) | `LibrarySourcesAndMissingModal.tsx`, `exclusion-repository.ts` | `phase3-library-playlist-relink` | MUST | `FIX` (`STG0-05`) + `MIGRATE` | M01, M04 |
| F05 | Multi-select & Batch Actions | `VERIFIED_WORKING` | `IMPLEMENTED_NOT_VERIFIED` | `LibraryPage.tsx` | `phase3-library-playlist-relink` | MUST | `KEEP` | M06 |
| F06 | Search (Unicode/VN không dấu) | `VERIFIED_WORKING` | `VERIFIED_WORKING` | `SearchPage.tsx`, `vietnamese-search.ts` | `vietnamese-search`, `phase611` | MUST | `IMPROVE` | M04, M06 |
| F07 | Playlist Create/Edit/Reorder/Art | `PROTECTED` / `VERIFIED_WORKING` | `KNOWN_FAIL` (`STG0-05` remote FK) | `PlaylistDetailPage.tsx`, `playlist-repository.ts`, `NotLibraryDatabase.kt` | `phase3-library-playlist-relink`, `uxr-stage2` | MUST | `FIX` (`STG0-05`) + `MIGRATE` | M01, M04 |
| F08 | Favorites | `VERIFIED_WORKING` | `VERIFIED_WORKING` | `playlist-repository.ts`, `NotLibraryDatabase.kt` | `phase3-library-playlist-relink` | MUST | `KEEP` + `MIGRATE` | M04 |
| F09 | Album Detail | `VERIFIED_WORKING` | `VERIFIED_WORKING` | `AlbumDetailPage.tsx` | `phase611-fixes-and-playback` | MUST | `KEEP` / `IMPROVE` identity | M04, M06 |
| F10 | Artist Detail | `VERIFIED_WORKING` | `VERIFIED_WORKING` | `ArtistDetailPage.tsx` | Indirect coverage (`COVERAGE_GAP`) | MUST | `IMPROVE` | M06 |
| F11 | Now Playing (Standard) | `PROTECTED` / `VERIFIED_WORKING` | `VERIFIED_WORKING` | `NowPlayingPage.tsx`, `HybridWaveformSeekBar.tsx` | `r19-playback-recovery`, `03-now-playing` | MUST | `KEEP` / `IMPROVE` | M06 |
| F12 | MiniPlayer & Transport Bar | `PROTECTED` / `VERIFIED_WORKING` | `KNOWN_FAIL` (`STG0-12`) | `MiniPlayer.tsx`, `DesktopMiniPlayerApp.tsx` | `audio-engine`; Android `android-aph-regression:127` FAIL | MUST | `FIX` (`STG0-12`) + `MIGRATE` | M01, M06 |
| F13 | Queue, Shuffle, Repeat, Autoplay | `VERIFIED_WORKING` | `KNOWN_FAIL` (`STG0-03`, `STG0-13`) | `PlaybackQueuePanel.tsx`, `AndroidPlaybackCoordinator.kt` | `phase2-playback-queue` | MUST | `FIX` (`STG0-03`, `STG0-13`) + `MIGRATE` | M01, M04 |
| F14 | Focus Vinyl (Arc + 260-bar Spectrum) | `PROTECTED` / `VERIFIED_WORKING` | `VERIFIED_WORKING` | `VinylTurntable.tsx`, `FocusMinimalLyrics.tsx`, `MobileFocusVinylView.tsx` | `r19-playback-recovery`, `05-focus-vinyl` | MUST | `KEEP` (bảo vệ vòng cung) | M06 |
| F15 | Orbital (360° Spectrum + Dual Wave) | `PROTECTED` / `VERIFIED_WORKING` | `VERIFIED_WORKING` | `NowPlayingPage.tsx`, `NveSpectrumCanvas.tsx` | `nve-imp03-04-integration`, `06-orbital` | MUST | `KEEP` | M06 |
| F16 | Lyrics (Custom > Sidecar .lrc > Embedded) | `VERIFIED_WORKING` | `VERIFIED_WORKING` | `lyrics-service.ts`, `FocusMinimalLyrics.tsx` | `lyrics-service`, `stage5-cjk-lyrics` | MUST | `MIGRATE` Rust lyrics | M04 |
| F17 | Track Info / Metadata Override / Artwork | `VERIFIED_WORKING` | `IMPLEMENTED_NOT_VERIFIED` | `TrackMetadataModal.tsx`, `artwork-service.ts` | `metadata-override`, `artwork-service` | MUST | `MIGRATE` | M04 |
| F18 | Audio Lab (Graphic/Parametric EQ, Bypass) | `VERIFIED_WORKING` | `VERIFIED_WORKING` | `AudioLabPage.tsx`, `QuickEqPopover.tsx`, `NotDspAudioProcessor.kt` | `phase7-audio-dsp`, `NotDspAudioProcessorTest` | MUST | `KEEP` + `MIGRATE` | M03, M06 |
| F19 | Statistics & Listening History | `VERIFIED_WORKING` | `IMPLEMENTED_NOT_VERIFIED` | `StatisticsPage.tsx`, `statistics-service.ts` | `stage5-profile-stats` | MUST | `MIGRATE` | M04 |
| F20 | Profile & Personalization (Themes/Fonts/BG) | `PROTECTED` / `VERIFIED_WORKING` | `VERIFIED_WORKING` | `ProfilePage.tsx`, `theme-presets.ts`, `system-appearance-service.ts` | `fix1-protected-parity`, `editorial-typography` | MUST | `KEEP` + `MIGRATE` | M03, M06 |
| F21 | Settings & Offline User Guide / About | `VERIFIED_WORKING` | `VERIFIED_WORKING` | `SettingsPage.tsx`, `UserGuideSection.tsx` | `phase521-ui-guide-sync` | MUST | `IMPROVE` | M06 |
| F22 | Codec Manager & External CLI Probe | `VERIFIED_WORKING` | `NOT_IMPLEMENTED` | `codec-manager.ts` | `codecs:verify`, `codec-manager` | MUST | `KEEP` isolated Trust Policy | M09 |
| F23 | Native Rust Audio (WASAPI / Symphonia) | `PROTECTED` / `IMPLEMENTED_NOT_VERIFIED` (DAC `NOT_RUN`) | `VERIFIED_WORKING` (`libnot_core.so`) | `not-audio`, `not-windows`, `not-android-jni` | `cargo test` (`37/37`), DAC `NOT_RUN` | MUST | `MIGRATE` (tách `rlib` cho Tauri) | M03 |
| F24 | Native Audio Analyzer (Spectrum/LUFS) | `VERIFIED_WORKING` | `IMPLEMENTED_NOT_VERIFIED` | `analyzer-ipc.ts`, `not-windows/src/analyzer.rs` | `not-native-analyzer-audit` (`4/4`) | MUST | `MIGRATE` Tauri channel | M03 |
| F25 | Connect Host & Client (LAN + Pairing) | `VERIFIED_WORKING` | `KNOWN_FAIL` (`STG0-03/04/07/10/11`) | `host-service.ts`, `connect-client.ts`, `NotConnectClient.kt` | `windows-host-v2-cross-platform` | MUST | `FIX` + `MIGRATE` sang Rust | M01, M05 |
| F26 | Host Power & Resource Budgets (ADPO/IRO) | `VERIFIED_WORKING` | `IMPLEMENTED_NOT_VERIFIED` | `host-power-manager.ts`, `not-core/src/resource.rs` | `phase65-power-management`, `resource.rs` | MUST | `KEEP` + `MIGRATE` | M03, M05 |
| F27 | Backup / Restore (User-facing + Auto) | `VERIFIED_WORKING` (backend) | `KNOWN_FAIL` (`STG0-05` UUID restore) | `backup-safety.ts`, `NotLibraryDatabase.kt` | `phase73-backup-safety` (`3/3`), M00 clone test | MUST | `FIX` + `IMPROVE` UI restore | M01, M04, M09 |
| F28 | Incremental Update (IUR) & What's New | `PROTECTED` / `VERIFIED_WORKING` | `DEFERRED` | `update-service.ts`, `controlled-nsis-updater.ts` | `iur-update-system` (`11/11`) | MUST | `MIGRATE` Tauri updater + ADR | M09 |
| F29 | Playback Diagnostics | `VERIFIED_WORKING` | `IMPLEMENTED_NOT_VERIFIED` | `diagnostics-service.ts` | `phase667-fix4-playback-diagnostics` | MUST | `KEEP` | M03, M08 |
| F30 | Remote Internet (Tailscale Funnel) | `VERIFIED_WORKING` | `NOT_RUN` (Physical 4G/5G) | `remote-gateway-service.ts`, `tailscale-funnel-provider.ts` | `phase63-remote-security` | DEFER | `DEFER` (khóa mặc định trên candidate 2.0) | M01, M09 |
| F31 | Google Drive Cloud Music | `PROTECTED` (v1.2) / `VERIFIED_WORKING` | `IMPLEMENTED_NOT_VERIFIED` | `cloud-drive-manager.ts`, `GoogleDriveAndroidClient.kt` | `unified-fix5-recovery` | DEFER | `DEFER` (khóa mặc định trên candidate 2.0; ghi rõ delta vs v1.2.0) | M01, M09 |
| F32 | NỐT Recap | `PROTECTED` (v1.2) / `VERIFIED_WORKING` | `IMPLEMENTED_NOT_VERIFIED` | `recap-service.ts` | `ecu08..11` | DEFER | `DEFER` (khóa mặc định trên candidate 2.0; ghi rõ delta vs v1.2.0) | M01, M09 |
| NEW-1 | Moments MVP (Gated) | `NOT_IMPLEMENTED` | `NOT_IMPLEMENTED` | — | Chưa có | NEW | `VALIDATE` (sau M04–06, cờ khóa mặc định) | M07 |
| NEW-2 | Adaptive Library MVP (Gated) | `NOT_IMPLEMENTED` | `NOT_IMPLEMENTED` | — | Chưa có | NEW | `VALIDATE` (sau M04–06, cờ khóa mặc định) | M07 |

- **Khoảng trống coverage chính:** `ArtistDetailPage`, `AlbumDetailPage` identity đa phiên bản, Hardware DAC WASAPI Exclusive, Android 24h/4G/5G/60-min lock-screen physical UAT (`STG0-16`), và đối chiếu 76 ca UAT khi có `NOT_2_0_UAT_CHECKLIST.md`.

---

## M03 Native Runtime Traceability Update (2026-12-27 · Gate G03)

| ID | M03 Tauri/Rust Status | Evidence |
|---|---|---|
| `F01`, `F11`, `F12`, `F14`, `F15` | `VERIFIED_HERITAGE_LOCKED` (Shared Renderer in `tauri-m03`) | `13/13` real WebView2 screenshots (`NOT_2_0_M03_VISUAL_HERITAGE_VERIFICATION.md`) |
| `F18`, `F20`, `F23`, `F24`, `F26`, `F29` | `IMPLEMENTED_VERIFIED_M03` (Rust Core + Tauri IPC + SMTC + ACRA) | `44/44` native workspace + `9/9` shell tests PASS; DAC hardware `PHYSICAL_PENDING` |
| `F02..F10`, `F13`, `F16`, `F17`, `F19`, `F27` | `DEFERRED_M04` (QA fixtures used in M03; prod DB isolated `exit 91`) | `feature_get_domain_status` |
| `F25` | `DEFERRED_M05` (Host POC preserved from M02; full migration M05) | `feature_get_domain_status` |
| `F30`, `F31`, `F32` | `FEATURE_FROZEN` (WAN, Google Drive, Recap explicitly blocked) | `feature_assert_not_frozen` PASS |

---

## M01 Update (2026-12-26)
- **Database & Library (`L01–L09`)**: Android `NotLibraryDatabase` v2 (`6409291`), `removeTracksFromLibrary`, Windows SQLite/backup tests (7/7 PASS) -> `VERIFIED_WORKING` (automated), clone restore verified.
- **Connect & Network (`N01–N12`)**: Dynamic stream target resolution, `LanDirectProvider.refreshListenAddresses()`, active-transport disconnect, 1s LAN probe, badge unlatch (`f0cbfea`, `b964f6b`) -> `IMPLEMENTED_NOT_VERIFIED` on physical Honor/DHCP/24h; `VERIFIED_WORKING` in automated suites.
- **Audio, Waveform & MiniPlayer (`A01–A10`)**: Hardened `trackWaveform` (`3d67fcd`), Fisher–Yates shuffle (`9c2d1b0`), `mini-player-live-waveform` (`cb9c434`) -> `VERIFIED_WORKING` (`507` Win tests, `88/88` Android TS tests, Rust Cargo PASS).
- **Android Lifecycle & Functional UI (`D01–D05`, `U01–U12`)**: `WAKE_MODE_NETWORK`, `POST_NOTIFICATIONS`, 5s/`onPause` save, QR error exits, landscape `rt = r + 24` (`9c2d1b0`, `6deb75c`) -> `VERIFIED_WORKING` (automated + `NOT_Phone_QA` emulator).
- **Feature Gates (`NOT_CANDIDATE_FEATURE_FREEZE=1`)**: `remoteInternet`, `googleDrive`, `recap` gated in `src/shared/contracts/feature-gates.ts` across IPC, `HostService`, and `android-api-shim.ts` (`db76bf4`, `c77bc5c`) -> `VERIFIED_WORKING`.

---

## M01-R11 Update (2026-12-26)
- **R11-B (`NotLibraryDatabase` v2 + Logical Integrity)**: Real SQLite file migration + orphan vs remote distinction verified (`3/3` PASS + Gradle PASS).
- **R11-C (Real Host–Client Integration)**: Packaged Windows M01 `NOT.exe --host-v2-uat` ↔ Android M01 APK on `NOT_Phone_QA` verified (`lan-direct` pairing, 1 device, dual-restart silent reconnect, offline error state, recovery, disconnect, revoke). Physical mDNS/DHCP/24h remain `NOT_RUN`.
- **R11-D (12 Active Playback Screenshots)**: `12/12` PNGs captured on `R11 Synthetic FLAC` (`empty: false, modeDom: true`) + `mini-player-live-waveform: true`.
- **R11-E (Packaged Runtime & Feature Gates)**: Stripped-`PATH` Windows smoke (`exit 0`, zero dev FFmpeg) & Android `BuildConfig.CANDIDATE_FEATURE_FREEZE` (`637f740`) verified.

---

## M02 Update (2026-12-26 · `feature/not-2.0-tauri-poc`)
- **M02-R02/R07 (Tauri 2 Shell & Packaging)**: Standalone `not-2-m02-poc.exe` (`16.15 MiB`) + NSIS (`6.29 MiB`), 0 Electron/Node/`addon.node`/FFmpeg, tray/single-instance/dialogs/shortcuts/isolation guard -> `POC_VERIFIED_PASS`.
- **M02-R03 (F23 Native Rust Audio)**: Pure-Rust `not-windows-audio` (`rlib`) direct from Tauri; 5/5 lossless fixtures bit-exact PCM + DSP bypass SHA-256; real WASAPI Shared + Exclusive (Realtek); `8.46 ms` open→play -> `POC_VERIFIED_PASS` (external USB DAC `PHYSICAL_PENDING`, lossy codecs M03).
- **M02-R04 (IPC & Telemetry)**: `216` Electron IPC reconciled to `110` commands + `2` Channels + `10` events (`35` deferred, `23` retired); least-privilege ACL + strict CSP (`media-src 'none'`); `10.7 Hz` ON / `0 Hz` OFF telemetry -> `POC_VERIFIED_PASS`.
- **M02-R05 (F02/F06/F07/F08/F27 Rust SQLite)**: `rusqlite 0.32` read-only M00 clone (`882` tracks, `5` playlists / `93` ordered entries, `3` favorites) + Vietnamese folding + Online Backup API/WAL/Commit/Rollback/Corrupt -> `POC_VERIFIED_PASS`.
- **M02-R06 (F25 Pure-Rust Host ↔ Android)**: Packaged `not-2-m02-poc.exe` LAN HTTPS Host verified live against unmodified Android M01-R11 APK (`637f740`) on `NOT_Phone_QA` (`10/10` PASS: invalid invite, TLS/SPKI pair, catalog, FLAC & ALAC Media3 streaming, HTTP `206` seek, Host restart silent reconnect, fail-closed `403` revoke) -> `POC_VERIFIED_PASS` (physical Honor Wi-Fi mDNS/DHCP `PHYSICAL_PENDING`).
- **M02-U01..U06 (UI/UX Exploration & Protected Features F01/F11/F12/F14/F15)**: 36-screenshot audit, 15 User Journeys, IA, Design System Draft, Interaction Contract, and 3 interactive Windows/Android prototypes (`concept-a`, `concept-b`, `concept-c` + `13` PNGs) -> `AWAITING_OWNER_CONCEPT_SELECTION`.

---

## M03-D00 Update — Design Heritage Lock & Governance Classification (2026-12-27)
- **Official Ruling (`NOT_2_0_DESIGN_DECISION_LEDGER.md` `DD-001..007`):** M02 Technical Architecture `APPROVED` for M03; Full Concept A/B/C Replacement `REJECTED` (`RESEARCH_REFERENCES_ONLY`); **NỐT Design Evolution** `APPROVED`; `IA-DEC-01..03` `NOT_AUTO_APPROVED`.
- **`LOCKED` Heritage Components (`NOT_2_0_DESIGN_HERITAGE_LOCK.md`):** `F01` Editorial 7-Card Gallery + Giant Typography (`YOUR MUSIC / YOUR WORLD`), `F14` Focus Vinyl (Windows left-cropped `1.45–1.56× vh` disc, `~2/3` visible artwork label, top-entering tonearm, 260-bar arc spectrum, FIX3 curved-arc 5/7/9-slot lyrics), `F15` Orbital (360° symmetric ring + left-shift lyrics), `F11/F12` `HybridWaveformSeekBar` + Floating MiniPlayer + `NỐT Mini` (`364×136` / `260×60`) + Android 24-bar Live Waveform, `F18` Quick EQ Slot A/B, `F20` `nốt.` / `n.` brand marks + Adaptive Glass / System Theme sync.
- **`EVOLVE` / `REDESIGN` Scope (M06):** Fix Android Light Mode Now Playing contrast (`04/05/06/10/11/12`), Orbital error banner collision & fallback purple donut, Android 6-row Library header bloat, Desktop 3-bar Library chrome clutter, MiniPlayer dark bleed-through & Android Landscape Home CTA overlap, and Connect raw IPC error rendering—without altering any `LOCKED` heritage geometry.


---

## M04 Update — Rust Storage, Library Parity & Queue Authority (2026-12-27 · `feature/not-2.0-m04-storage-library`)
- **M04-R01/R02 (`not-storage` Pure-Rust SQLite)**: Replaced all 11 Electron `better-sqlite3` repositories with `native/crates/not-storage` (`rusqlite 0.32` WAL + Online Backup API + v15 additive schema); zero `better-sqlite3`/Node/N-API in Tauri.
- **M04-R03 (Real M00 Migration & Fault Injection)**: Migrated M00 clone (`882` tracks, `131` albums, `107` artists, `5` playlists / `93` ordered entries, `3` favorites, `1,129` sessions) with `PRAGMA integrity_check = ok` and `0` FK violations; `4/4` tests PASS.
- **M04-R04/R05/R06 (Identity, Metadata & Incremental Scanner)**: Stable `track_id` / `source_id`, lazy streaming SHA-256 exact-copy foundation, `lofty 0.22` across all 7 protected codecs, non-destructive `remove_tracks_from_library`, offline `source_unavailable` protection, and `track_metadata_overrides` preservation; `2/2` tests PASS.
- **M04-R07/R08/R09/R10 (Search, Collections, `QueueAuthority` & Session Restore)**: Vietnamese folded search (`12.74 ms` @ 10K tracks), NULL album normalization, atomic playlist reorder + `uxr.remote_*` preservation, single `QueueAuthority -> PlaybackEngine`, atomic non-auto-playing `SessionStore`; `3/3` tests PASS.
- **M04-R12/R13/R14/R18 (Shared Renderer, Security, Benchmark & Packaged Reference)**: `10/10` real-data WebView2 screenshots PASS (`0` Sev0/Sev1), `exit 91` production DB guard, `392.86 ms` cold start median, `6.18 MiB` NSIS installer in `qa/packaged/not-2.0-m04-library-reference/`.


---

## M04-R20 Update — Stable UI Parity Restoration (2026-12-27 · `fix/not-2.0-m04-r20-stable-ui-parity`)
- **R20-C..E (Shared Renderer & Modes)**: Restored `src/renderer/src/app/App.tsx`, `Sidebar`, `TopHeader`, `HomePage`, `PlaylistsPage` (`EditorialPlaylistGallery`), `LibraryPage`, `NowPlayingPage` (Standard without vinyl/tonearm, Focus Vinyl, Orbital), `MiniPlayer`, `QueueDrawer`, `AudioLabPage`, `SettingsPage`.
- **R20-F..G (Liquid Glass & White Box Fix)**: Restored `lp-ambient-layer`, `.lp-glass-*` blur/transparency, `lossless-media://localhost/` protocol handler, transparent bottom-right `mini-player`, and `#080A0F` main window backing.
- **R20-H..L (QA Separation, Regression & Package)**: Removed all QA labels from user-facing UI; packaged `qa/packaged/not-2.0-m04-r20-stable-ui-reference/` (`not-2-m04-r20-stable-ui.exe` `17.34 MiB`, NSIS `6.58 MiB`); Cold Start `449.89 ms`, Focus Vinyl CPU `23.4%`, `exit 91` guard & all 7 baseline hashes untouched.


## M05 Update — Rust Host–Client & Android Integration (2026-12-27 · `feature/not-2.0-m05-rust-host-client`)
- **M05-R01 (`ALAC-AUTOPLAY`):** Fixed ES import hoisting via `tauri-m04/src/bootstrap-tauri-api.ts` + Tauri 7-codec native routing (`audio-engine.ts`); `0` `ERR_ALAC_DECODE` in live WebView2.
- **M05-R02..R12 (`not-connect`):** Implemented pure-Rust TLS 1.2+ Host (ECDSA P-256 + IP SANs, SPKI pinning, One-Time Invite & Manual Approval, `429` lockout, `60s` token rotation grace, fail-closed `403` revoke + active-stream abort, `_doremi._tcp.local.` mDNS, `StorageCatalogProvider`, Host Shuffle).
- **M05-R13..R23 (Android, Desktop & Packaging):** Verified unmodified Android M01-R11 APK (`637f740`) on `NOT_Phone_QA` + Gradle `testDebugUnitTest`; wired `ServerPage.tsx` via `tauri-connect-bridge.ts`; packaged `qa/packaged/not-2.0-m05-ecosystem-reference/`.


## M05-HOTFIX-01 Update — Dynamic Host Identity, TLS & Reconnection Reliability (2026-12-28)
- **F25 (`Connect Host & Client`):** Upgraded `not-connect` with dynamic RFC1918 LAN endpoint detection, keypair-preserving X.509 SAN auto-renewal + hot-reload `TlsAcceptor`, Win32 network change watcher, `doremi-pair` v1 QR + offline `qrDataUrl`, and Android `NotConnectClient.kt` / `NotPlaybackService.kt` / `connect-store.ts` reconnection hardening. Verified across M01-R11 backward compat (`637f740`) and Hotfix-01 APK on `NOT_Phone_QA` (`NET-01/02/03/04/05/06/09/13/14/15/17`, `0` ANR).
- **F29 (`Visual & ALAC Parity`):** Resolved `?route=server` startup race via `get_startup_url_query` (`6/6` `ready: true`, `0` `ERR_ALAC_DECODE`).
