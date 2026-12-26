# NỐT — WAVE 1: BÁO CÁO TỔNG HỢP BASELINE & SOURCE INTEGRITY

- **Chế độ thực thi:** `ANTIGRAVITY_ONLY`
- **Trạng thái dự án:** `FEATURE_FREEZE_ACTIVE` · `STABILIZATION_MODE` · `WINDOWS_STABLE_PROTECTED`
- **Ngày hoàn tất:** 2026-12-26
- **Cổng nghiệm thu:** `WAVE_1_COMPLETE — READY_FOR_OWNER_REVIEW`

---

## 1. Baseline trước và sau Wave 1

| Thành phần | Trước Wave 1 (Stage 0) | Sau Wave 1 |
|---|---|---|
| **Windows Stable (`v1.2.0`)** | Nhánh `release/windows-v1.2.0` (`daf090173104ec2b513994eafcfd6d4a78d41f42`), tag `v1.2.0`, `release/v1.2.0/` `8/8` SHA-256 MATCH | **Giữ nguyên 100%**, không sửa/rebuild; `8/8` artifact & `%APPDATA%\Lossless Player\library.db` khớp SHA-256 |
| **Windows Host v2 (cũ)** | Nhánh `feat/windows-host-v2.0-cross-platform` (`d6fd3fbfba25b29aa405d2329cd2b4c831f22c9a`) nằm trên `c8bcf45` (IPX 2.0 đã hủy) + 6 file đang sửa dở | **Giữ nguyên nhánh cũ làm tham chiếu**, không xóa; đã tạo checkpoint WIP riêng và tách ghép sạch sang nhánh mới |
| **Windows Host v2 Clean Candidate** | Chưa tồn tại | Nhánh `fix/windows-host-v2-clean-baseline` từ `1f62719` + `2f2b9dd` (`a507297`) + `d6fd3fb` (`91d6f5c`), **0 dòng IPX 2.0** |
| **Android (`G:\NOT-Android-Phone`)** | `feat/android-phone-v1.0.0` @ `daf0901` + **1.000 mục chưa commit/untracked** (`181` source/config/test/doc + `819` build/IDE/secret/artifact), chưa có commit | Commit checkpoint sạch `9e097bd9f90cf2fab7aa6bc3be3713755dd24316`, tag `checkpoint/android-rc14-hotfix2-wave1`, `.gitignore` đã khóa secret/build, **chưa push** |
| **Phiên bản Android** | `1.0.0-rc.14-hotfix.2` (`versionCode = 10116`, `com.losslessplayer.android`) | Giữ nguyên `1.0.0-rc.14-hotfix.2` (`10116`), xác minh `assembleDebug` & `testDebugUnitTest` PASS |

---

## 2. Git checkpoint Windows và Android

### Windows (`G:\Source code DoReMi`)
- **Backup file WIP không ghi đè:** `backups/wave1-host-v2-wip-checkpoint-20261226/`
  - `git-status.txt`, `wip-full.patch`, `wip-waveform-endpoint.patch`, `CHECKPOINT_MANIFEST.json`, và bản sao nguyên vẹn 6 file sửa dở.
  - Phân loại:
    - `HOST_WIP_DEFERRED_STG0_06`: `src/main/services/connect/host-service.ts`, `src/shared/types/connect.ts`, `tests/windows-host-v2-cross-platform.test.ts` (endpoint `trackWaveform` giữ lại cho đợt Connect Reliability vì còn lỗi `STG0-06`).
    - `MEMORY_STAGE0`: `.ai-context/CHANGELOG.md`, `.ai-context/CURRENT_STATE.md`, `.ai-context/NEXT_TASK.md`.
- **Git Checkpoint Branch:** `checkpoint/windows-host-v2-wip-20261226` @ `ea6c4c819d3ce7224669bd8da154ede3cff1417f` (rẽ từ `d6fd3fb`, không sửa `feat/windows-host-v2.0-cross-platform`).

### Android (`G:\NOT-Android-Phone`)
- **Phân loại toàn bộ 1.000 mục chưa commit/untracked trước checkpoint:**
  - `Production source`: `90` (`src/`, `android/app/src/main/java/`, `native/crates/not-android-jni/`)
  - `Tests`: `29` (`tests/android-*.test.ts`, `android/app/src/test/`, `native/crates/not-audio/tests/`)
  - `Documentation`: `16` (`.ai-context/ANDROID_*.md`, `docs/cross-platform/*`)
  - `Build configuration`: `24` (`package.json`, `vite.config.ts`, `build.gradle.kts`, `gradlew*`, `scripts/`, `.github/workflows/build-android.yml`)
  - `Assets`: `18` (`android/app/src/main/res/**`, `android/app/src/main/assets/` [58 file `dist/` đã bị ignore bởi `dist/`])
  - `Generated files`: `815` (`android/app/build/`, `android/build/`, `android/.gradle/`, `android/.idea/`, `android/.kotlin/`)
  - `Build artifacts`: `6` (gồm `jniLibs/{arm64-v8a,armeabi-v7a,x86_64}/libnot_core.so` được giữ lại để build APK không cần NDK rebuild; APK trong `release/` đã bị ignore)
  - `Secrets`: `1` (`android/local.properties` — **đã loại trừ**)
  - `Signing keys`: `1` (`android/keystore.properties` — trỏ ra ngoài repo tới `C:\Users\Admin\.not-tv-keystore\not-tv-release.jks`; **đã loại trừ**)
  - `User data`: `0` (không có `.db`/`.sqlite` trong repo)
- **Snapshot an toàn trước thao tác:** `G:\NOT-Android-Phone\backups\wave1-android-rc14-hotfix2-snapshot-20261226\` (`180` file source/config/test/doc/asset, loại trừ `2` file nhạy cảm và `818` file build/generated; `SNAPSHOT_MANIFEST.json`).
- **Gia cố `.gitignore`:** Bổ sung `keystore.properties`, `local.properties`, `google-services.json`, `*.p12`, `*.pfx`, `android/build/`, `android/app/build/`, `android/.gradle/`, `android/.idea/`, `android/.kotlin/`. Đã xác minh qua `git check-ignore -v`.
- **Local Checkpoint Commit & Tag (KHÔNG PUSH):**
  - Branch: `feat/android-phone-v1.0.0`
  - Commit: `9e097bd9f90cf2fab7aa6bc3be3713755dd24316` (`181 files changed`)
  - Tag: `checkpoint/android-rc14-hotfix2-wave1`
  - **Khả năng tái tạo `RC14-hotfix.2`:** Khớp cấu hình Gradle (`versionName = "1.0.0-rc.14-hotfix.2"`, `versionCode = 10116`, `applicationId = "com.losslessplayer.android"`, `compileSdk = 35`, `minSdk = 26`, `targetSdk = 35`) và timestamp build (`2026-12-25 16:36:48` ngay sau source `16:30–16:34`); bản release `.apk` đã có sẵn `SHA-256: d20e3be2f53961727906f8e605225b9d571ec0ab20f6b04ca7b984b70852c400` tại `release/android-phone/rc14-hotfix-02/`. Lưu ý: build **release** có chữ ký vẫn phụ thuộc vào file cục bộ `android/keystore.properties` và keystore ngoài repo (cố tình không đưa vào Git).

---

## 3. Baseline commit được lựa chọn và lý do

- **Đối chiếu `daf0901` vs `1f62719`:**
  - `daf0901` (`release/windows-v1.2.0`, `tag: v1.2.0`, `2026-12-18 23:27:49 +0700`): Commit phát hành Windows Stable `v1.2.0` (`39/39 PASS`).
  - `1f62719` (`feature/not-v1.2.0-unified-iur`, `2026-12-18 23:58:55 +0700`): Chỉ đi trước `daf0901` đúng `3` commit CI/metadata (`354b545`, `f9b0ff6`, `1f62719`), chạm **0 file** trong `src/`, `native/`, `build/`, `assets/`, `resources/`, `electron-builder.yml` (chỉ cập nhật `.github/workflows/{build,release}-windows.yml`, `package.json`/`package-lock.json` lên `1.2.0`, `docs/USER_GUIDE.md` header `v1.2.0`, `scripts/iur/sync-version.mjs`, `scripts/verify-electron-sqlite.mjs`, `tests/ci-workflow-consistency.test.ts`, `tests/phase710-brand-glass-rc5.test.ts`).
- **Quyết định chọn:** **`1f62719`** làm gốc cho nhánh `fix/windows-host-v2-clean-baseline`, vì giữ nguyên 100% mã nguồn runtime/UI của `daf0901` đồng thời có sẵn kiểm tra đồng bộ phiên bản `1.2.0` và `verify-electron-sqlite.mjs`.

---

## 4. Danh sách thay đổi Host v2 đã tích hợp

Trên `fix/windows-host-v2-clean-baseline` (từ `1f62719`):
1. **Cherry-pick `2f2b9dd` → `a507297` (Native Analyzer Fix, 8 file):**
   - `native/crates/not-audio/src/acra/spectrum.rs`, `native/crates/not-windows/src/analyzer.rs`, `native/crates/not-windows/src/lib.rs`, `src/main/native/analyzer-ipc.ts`, `src/main/native/analyzer-worker.ts`, `tests/not-native-analyzer-audit.test.ts`, `NOT_NATIVE_ANALYZER_AUDIT_REPORT.md`, `.vscode/settings.json`.
   - *Điều chỉnh tối thiểu khi tách khỏi IPX:* bỏ đường dẫn IPX-only `src/renderer/src/utils/use-track-waveform.ts` khỏi danh sách consumer trong `tests/not-native-analyzer-audit.test.ts:166`.
2. **Cherry-pick `d6fd3fb` → `91d6f5c` (Windows Host v2.0 Core, 28 file):**
   - Host & Connect: `host-service.ts`, `device-auth-service.ts`, `playback-proposal.ts` (mới), `remote-gateway-service.ts`, `connect-client.ts`, `connect-repository.ts`, `src/shared/types/connect.ts`.
   - Runtime & Isolation: `src/main/index.ts`, `src/main/utils/user-data-path.ts` (`--host-v2-uat` → `%APPDATA%\NOT-Host-v2-UAT`).
   - Database: `src/main/database/migrations.ts` (SQLite v14 `client_installation_id` unique index), `src/main/database/backup-safety.ts`.
   - Docs, Scripts & Tests: `docs/USER_GUIDE.md`, `src/shared/user-guide/guide-content.ts`, `docs/cross-platform/*`, `scripts/cross-platform/*`, `tests/helpers/connect-remote-fixture.ts`, `tests/phase63-remote-security.test.ts`, `tests/windows-host-v2-cross-platform.test.ts`.
   - Giải quyết xung đột sạch ở `.ai-context/{CHANGELOG,CURRENT_STATE,NEXT_TASK}.md` (chỉ giữ baseline `v1.2.0` + Host v2, không giữ mục IPX 2.0).
3. **Thay đổi giữ ngoài Clean Candidate (đã checkpoint riêng):**
   - Endpoint `trackWaveform` WIP (`STG0-06`: `D:\ffmpeg...`, timeout race, cache không giới hạn) giữ nguyên ở `checkpoint/windows-host-v2-wip-20261226` (`ea6c4c8`) và `backups/wave1-host-v2-wip-checkpoint-20261226/`.

---

## 5. Bằng chứng IPX (`c8bcf45`) không bị đưa trở lại

- `git diff 1f62719..HEAD -- src/renderer/` trả về **0 dòng** (100% UI Renderer giống nguyên bản Windows Stable `v1.2.0`).
- Xác nhận **6/6 file IPX-only không tồn tại** trên `fix/windows-host-v2-clean-baseline`: `adaptive-geometry.ts`, `adaptive-rotation.ts`, `radial-waveform.ts`, `use-track-waveform.ts`, `scripts/ipx01/visual-qa.cjs`, `tests/ipx01-immersive-playback-2.0.test.ts`.
- Tìm kiếm symbol IPX (`adaptive-geometry`, `adaptive-rotation`, `radial-waveform`, `ipx01`, `eclipseTonearm`) trên `src/main/`, `src/shared/`, `native/`, `scripts/cross-platform/`: **0 kết quả**.
- Xác nhận `src/main/services/connect/host-service.ts` không chứa đường dẫn FFmpeg máy dev (`ffmpeg-2026`).

---

## 6. Kết quả Protected Feature Regression

| Hạng mục bảo vệ | Kết quả xác minh | Bằng chứng |
|---|---|---|
| Protected R19 UI, Standard Now Playing, Focus Vinyl, Orbital, Static Waveform, Radial Lyrics, MiniPlayer, Floating Player, Editorial Gallery 7 cards, Theme & Personalization | **PASS (100% nguyên vẹn)** | `git diff 1f62719..HEAD -- src/renderer/` = 0 dòng; `tests/fix1-protected-parity.test.ts`, `r19-playback-recovery.test.ts`, `nve-imp03-04-integration.test.ts` PASS |
| Rust Native Audio Core & Native Analyzer | **PASS** | `cargo test --locked --workspace` PASS; `tests/not-native-analyzer-audit.test.ts` 4/4 PASS |
| Local Playback, Library & Playlist, Incremental Update (IUR) | **PASS** | Full Node & Full Electron `488/488` PASS (`14` Tauri SKIP); `iur-update-system.test.ts` PASS |
| Host/Client Connection & API v1/v2 Compatibility | **PASS** | `tests/windows-host-v2-cross-platform.test.ts` & `phase63-remote-security.test.ts` PASS; `playback-proposal.ts` chỉ đọc, không chạm `AudioEngine` / `player-store` local |
| Migration Database, Backup/Restore & Cô lập Profile Host v2 | **PASS** | `tests/database.test.ts` & `phase73-backup-safety.test.ts` (3/3) PASS; `user-data-path.ts` cô lập `%APPDATA%\NOT-Host-v2-UAT`; `%APPDATA%\Lossless Player\library.db` không đổi SHA-256 |

---

## 7. Kết quả kiểm thử Windows và Android

### Windows (`fix/windows-host-v2-clean-baseline`)
- `npm run lint` (`tsc --noEmit`): **PASS**
- `npm run verify:sqlite`: **PASS** (`electron=45.4.1`, `modules=150`)
- `node scripts/iur/sync-version.mjs --check`: **PASS** (`1.2.0`)
- `npm run docs:sync -- --check`: **PASS**
- `npm run codecs:verify`: **PASS** (`manifest.json` only)
- `npm run build`: **PASS** (`electron-vite` + `nrc04` + `verify-build`)
- `npm run smoke:electron`: **PASS** (`packaged=false, electron=45.4.1`)
- `cargo test --manifest-path native/Cargo.toml --locked --workspace`: **PASS** (`0` failed, `3` ignored fixture tests)
- Targeted Tests (10 file): **46/46 PASS**
- Full Node Regression (`DOREMI_REAL_FFMPEG_DIR` FFmpeg 9.1): **488 PASS / 0 FAIL / 14 SKIP** (`502 total`, `33.14s`) — log: [`logs/windows-full-node.log`](./logs/windows-full-node.log)
- Full Electron Regression (`DOREMI_REAL_FFMPEG_DIR` FFmpeg 9.1): **488 PASS / 0 FAIL / 14 SKIP** (`502 total`, `22.65s`) — log: [`logs/windows-full-electron.log`](./logs/windows-full-electron.log)

### Android (`G:\NOT-Android-Phone` @ `9e097bd`)
- `npx tsc --noEmit`: **PASS** (`0` errors)
- `npm run build:android:assets`: **PASS** (`1829 modules`)
- `.\gradlew.bat testDebugUnitTest assembleDebug --no-daemon`: **PASS** (`BUILD SUCCESSFUL in 15s`)
- Android TS Regression (18 file): **77 PASS / 1 FAIL** (`78 total`) — ghi nhận trung thực **1 FAIL** tại `tests/android-aph-regression.test.ts:127` (`mini-player-live-waveform`, `STG0-12`, chưa thuộc phạm vi sửa Wave 1)
- Honor X9e Pro Physical ADB: **NOT_RUN / BLOCKED** (`adb devices -l` = 0 thiết bị kết nối)

---

## 8. Trạng thái backup và rollback

- **Windows Stable `v1.2.0` (`release/v1.2.0/`):** Nguyên vẹn `8/8` core artifact (`NOT-1.2.0-x64-setup.exe` `a5815cc8...`, `win-unpacked/NOT.exe` `e32ce889...`, `addon.node` `19457c86...`).
- **Live Production Profile (`%APPDATA%\Lossless Player`):** Khớp 100% với `backups/stage0-stable-v1.2.0-backup-20261226/` (`library.db` `80f939b38d0e8db777cd4b18191b20687726c6a897e5f0321ccfbe6fa0f1bc91`, `session-restore.v1.json` `c7b30c30...`).
- **Backup R19 lịch sử:** `backups/r19-final-stabilization-checkpoint/` giữ nguyên.
- **Host v2 UAT Profile (`%APPDATA%\NOT-Host-v2-UAT`):** Cô lập hoàn toàn qua `--host-v2-uat` (`user-data-path.ts`); SQLite v14 là forward-only, nếu quay về Stable `v1.2.0` sử dụng backup từ `%APPDATA%\Lossless Player` hoặc `backups/stage0-stable-v1.2.0-backup-20261226/`.
- **Windows WIP Checkpoint:** `checkpoint/windows-host-v2-wip-20261226` (`ea6c4c8`) + `backups/wave1-host-v2-wip-checkpoint-20261226/`.
- **Android Snapshot & Checkpoint:** `G:\NOT-Android-Phone\backups\wave1-android-rc14-hotfix2-snapshot-20261226\` + commit `9e097bd` + tag `checkpoint/android-rc14-hotfix2-wave1`.

---

## 9. Trạng thái kiểm kê quyền sử dụng (`STG0-09`)

### Kết quả kiểm kê chi tiết
- **Rust Cargo (`cargo metadata --offline --locked`, 81 crate tổng / 78 external):**
  - `9` crate **Symphonia (`0.5.5`, MPL-2.0)** liên kết tĩnh trong `addon.node` và `libnot_core.so`: **RISK_IDENTIFIED** — thiếu thông báo MPL-2.0 và hướng dẫn lấy mã nguồn trong `THIRD_PARTY_NOTICES.md` & `resources/licenses/`.
  - `encoding_rs@0.8.44` (`(Apache-2.0 OR MIT) AND BSD-3-Clause`): thiếu attribution BSD-3-Clause.
  - `3` crate nội bộ (`not-audio`, `not-core`, `not-windows`): `UNSPECIFIED` (nên gắn `license` rõ ràng).
- **Windows & Android NPM (`package-lock.json` prod tree):**
  - Windows (`fix/windows-host-v2-clean-baseline`): `9` direct prod deps (`MIT`, `ISC`, `OFL-1.1` `@fontsource/poppins`, `Apache-2.0` `jsqr`); transitive prod: `MIT:41, OFL-1.1:1, ISC:8, BSD-3-Clause:1, Apache-2.0:1`. Lưu ý `electron-updater@6.8.11` (`MIT`) nằm trong `devDependencies`/runtime import (`windows-update-provider.ts`) nhưng thiếu trong `THIRD_PARTY_NOTICES.md` & `electron-builder.yml`.
  - `@mgz-dev/alac@0.1.1`: Đã đọc `NOTICE` — yêu cầu giữ nguyên thông báo MIT của `alicebob/alac` và `David Hammerton` (2005); hiện `electron-builder.yml` mới copy `LICENSE`, **chưa copy `NOTICE`**.
  - Android NPM prod tree: `MIT:51, OFL-1.1:1, Python-2.0:1, ISC:9, BlueOak-1.0.0:2, BSD-3-Clause:1, Apache-2.0:1`.
- **Android Gradle (`releaseRuntimeClasspath`):**
  - Đã kiểm kê: `kotlin-stdlib:2.1.10`, `androidx.core/appcompat/activity/webkit/browser/documentfile`, `androidx.media3:media3-{exoplayer,session,common,datasource}:1.5.1`, `com.google.zxing:core:3.5.3` (đều `Apache-2.0`). `G:\NOT-Android-Phone\THIRD_PARTY_NOTICES.md` hiện là bản sao cũ của Windows `1.0.0-rc.9` → `REMOVE_OR_REPLACE`.
- **FFmpeg & Codecs:** `resources/codecs/manifest.json` chỉ có metadata (0 `.exe` nhúng). Nhánh sạch `fix/windows-host-v2-clean-baseline` đã **loại bỏ** đường dẫn `D:\ffmpeg-...-full_build` (GPL-3.0).
- **Kiểm kê `public/assets/aistudio/` (KHÔNG XÓA):**
  - Gồm 5 file từ commit khởi tạo `eeb62b0`: `image_5b9390c8.png` (`200,448 B`, PNG), `image_79333423.png` (`786,866 B`, PNG), `Paste_November_23__2026_-_1_42AM_324250de` (`58,701 B`, text `# LOSSLESS...`), `Paste_November_23__2026_-_3_04PM_db30e04b` (`36,719 B`, text `# DOREMI...`), `Paste_November_23__2026_-_8_41PM_4bddb1b3` (`43,500 B`, text `# DOREMI...`).
  - **Tham chiếu & Đóng gói:** **0 tham chiếu** trong `src/`, `android/`, `scripts/`, `electron-builder.yml`, `vite.config.ts`; **không có trong gói cài** (`Vite root = src/renderer`).
  - **Trạng thái:** **`NEEDS_REVIEW`** — đề xuất cách ly hoặc xóa sạch khỏi repo ở đợt xử lý sau khi Product Owner phê duyệt.
- **Danh sách phạm vi cần khóa trên bản chia sẻ đầu tiên (không xóa khỏi Windows Stable `v1.2.0`):**
  1. **Remote Internet (Tailscale Funnel):** UI `ServerPage.tsx`, IPC `connect:host-*-remote*` / `connect:client-*-remote*`, HTTP `POST /api/v1/remote/provision`, `RemoteGatewayService`, Android `NotConnectClient.remoteProvisionIo`.
  2. **Google Drive:** UI `GoogleDriveSettingsSection.tsx`, `App.tsx:148` (`cloudStore.initialize()`), `lossless-media://gdrive-*`, 23 `cloud:*` IPC, Android `oauth2redirect` deep link & `gdrive*` bridge.
  3. **Recap:** UI `StatisticsPage.tsx` (`viewMode === 'recap'`), 8 `recap:*` IPC (`RecapService`).

---

## 10. Các lỗi vẫn còn tồn đọng

| Issue ID | Trạng thái sau Wave 1 | Ghi chú / Kế hoạch xử lý |
|---|---|---|
| **STG0-01** | `RESOLVED_ON_CLEAN_BRANCH` | Đã tách sạch lên `fix/windows-host-v2-clean-baseline` (`91d6f5c`), 0 IPX UI |
| **STG0-02** | `RESOLVED_LOCAL_CHECKPOINT` | Đã commit `9e097bd` + tag `checkpoint/android-rc14-hotfix2-wave1` (chờ remote riêng nếu muốn push) |
| **STG0-15** | `MITIGATED_ISOLATED` | Giữ cô lập `%APPDATA%\NOT-Host-v2-UAT` + rollback bằng backup `v1.2.0` |
| **STG0-03..STG0-14** | `OPEN` (`STG0-12` = `FAIL`) | Chuyển sang đợt sửa lỗi hợp nhất tiếp theo (Wave 2–4) |
| **STG0-16** | `BLOCKED` | Chờ gắn Honor X9e Pro qua ADB & DAC vật lý |

---

## 11. Phương án gom Wave tiếp theo

Để giảm chia nhỏ RC/hotfix theo yêu cầu Product Owner, đề xuất gom thành **2 đợt triển khai gọn**:
1. **Đợt 2 (Consolidated Stabilization — Gộp Wave 2 + Wave 3 + Wave 4):**
   - Khóa tính năng ngoài phạm vi (`STG0-14`) + sửa DB/Backup/Track Removal Android (`STG0-05`).
   - Toàn bộ cụm Connect Reliability & Handover (`STG0-03`, `STG0-04`, `STG0-06` bản sạch không hardcode `D:\ffmpeg`, `STG0-07`, `STG0-10`, `STG0-11`).
   - Playback Core & UI/UX Android (`STG0-08`, `STG0-12`, `STG0-13`).
   - Kiểm chứng 1 lần trên Windows + Android + Honor X9e Pro (nếu được gắn ADB).
2. **Đợt 3 (Compliance & Release Gate — Wave 5):**
   - Cập nhật `THIRD_PARTY_NOTICES.md` + `electron-builder.yml` (MPL-2.0 Symphonia, `electron-updater`, `@mgz-dev/alac` `NOTICE`, AndroidX/Media3/ZXing), xử lý `public/assets/aistudio/` theo phê duyệt PO, và đóng gói + Physical UAT tổng hợp 1 lần cuối.

---

## 12. Giờ công thực tế và giờ công dự kiến cập nhật

- **Giờ công thực tế Wave 1:** ~0.6h thực thi tự động (`ANTIGRAVITY_ONLY`: verify hashes, backups, Android snapshot/gitignore/checkpoint, cherry-pick sạch, full Node/Electron/Cargo/Gradle/TS regression, license & asset audit, báo cáo).
- **Giờ công dự kiến còn lại:** ~46–48h (Đợt 2 gộp Wave 2–4 ~38–40h; Đợt 3 Wave 5 ~8h, giảm chi phí đóng gói/UAT lặp lại nhờ gom Wave).

---

## 13. Các thao tác Product Owner cần thực hiện

1. Duyệt kết quả Wave 1 (`fix/windows-host-v2-clean-baseline` & Android checkpoint `9e097bd`).
2. Xác nhận phương án xử lý `public/assets/aistudio/` (cách ly/xóa khỏi repo ở Đợt 3).
3. (Tùy chọn) Cung cấp URL remote Git riêng cho `G:\NOT-Android-Phone` nếu muốn push nhánh Android lên GitHub (hiện `origin` vẫn trỏ `G:\Source code DoReMi`).
4. Kết nối **Honor X9e Pro** qua USB/ADB khi bước vào Đợt 2/3 để kiểm tra vật lý ngay trong quá trình ổn định.

---

**WAVE_1_COMPLETE — READY_FOR_OWNER_REVIEW**
