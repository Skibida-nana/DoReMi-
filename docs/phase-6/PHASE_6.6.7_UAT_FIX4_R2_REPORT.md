# Báo cáo Kỹ thuật — DoReMi Phase 6.6.7 UAT-FIX4-R2

- **Task ID**: `PHASE-6.6.7-UAT-FIX4-R2` (*Machine-Specific Vinyl Rotation & Playback Diagnostics*)
- **Chế độ điều phối**: `HYBRID` (**Antigravity** Orchestrator/UI + **Codex CLI** Technical Implementation & Cross-Review `read-only`)
- **Ứng viên phát hành**: [`release/v1.0.0-rc.9-phase66-uat-fix.4-r2/`](../../release/v1.0.0-rc.9-phase66-uat-fix.4-r2/SHA256SUMS.txt) (`buildId = phase66.7-uat-fix4-r2-20261202`)
- **Checkpoint khôi phục**: [`backups/phase-6.6.7-pre-uat-fix4-r2-checkpoint/`](../../backups/phase-6.6.7-pre-uat-fix4-r2-checkpoint/README-ROLLBACK.md) (`66` tệp working tree FIX4)

---

## 1. Phân tích Nguyên nhân Gốc (`Root Cause`)

1. **`PLAYBACK_DIAGNOSTICS_UI_ROOT_CAUSE` (`NAVIGATION_OR_LAYOUT_DISCOVERABILITY` — không phải thiếu code trong bundle)**:
   - Kiểm tra trực tiếp `app.asar` của bản FIX4 xác nhận `SettingsPage` đã chứa `Chẩn đoán phát nhạc`, `Bắt đầu ghi`, `Dừng ghi`, `Xuất JSON` và `buildId = phase66.7-uat-fix4-20261201`.
   - Tuy nhiên, tab mặc định `Cài đặt → Phát nhạc` không có lối tắt hay chỉ dẫn tới `Chẩn đoán phát nhạc`, nút `Chẩn đoán phát nhạc` trên `ServerPage` chỉ gọi `uiStore.navigate('settings')` (mở nhầm tab `Phát nhạc`), và `AboutSection` chưa hiển thị `buildId` để người dùng đối chiếu bản đang chạy.
   - **Khắc phục**: Thêm thẻ lối tắt **"Mở Chẩn đoán phát nhạc"** ngay cuối `Cài đặt → Phát nhạc`, thêm `uiStore.openSettingsSection('diagnostics')` (kèm phát snapshot mới cả khi `SettingsPage` đang mở), và hiển thị `buildId` trong `Cài đặt → Giới thiệu`.

2. **`VINYL_ROTATION_ROOT_CAUSE` (`NOT_CONFIRMED` trên Máy B vật lý)**:
   - Phát hiện và sửa lỗ hổng ép kiểu boolean trong `loadInitialPreferences()` tại [`ui-store.ts`](../../src/renderer/src/stores/ui-store.ts) (trước đây `...stored` giữ nguyên chuỗi/số như `"false"`, `"off"`, `0` thay vì chuẩn hóa boolean).
   - Bổ sung tách bạch **`persistedVinylRotationPreference`** (đọc đúng khóa hoạt động `doremi_personalization_prefs_v1` theo cùng quy tắc `coercePrefBool`), **`hydratedVinylRotationPreference`**, **`effectiveVinylRotationPreference`**, `preferenceSource` và `preferenceHydrationState` trong `playback-trace.ts` & `VinylTurntable.tsx`.
   - Bổ sung hai chế độ khởi chạy chẩn đoán an toàn tại [`src/main/index.ts`](../../src/main/index.ts) kèm 2 launcher `.cmd`: `--diagnostic-profile` (tạo thư mục tạm biệt lập `mkdtempSync` dưới `%TEMP%`, kiểm tra containment `realpathSync` cho `library.db`) và `--diagnostic-disable-gpu` (chỉ có hiệu lực khi đi kèm `--diagnostic-profile`), đồng thời đọc `hardwareAccelerationEnabled` thực tế từ `gpuFeatureStatus` tại [`register-ipc.ts`](../../src/main/ipc/register-ipc.ts).

---

## 2. Đóng góp Đa Agent (`Antigravity` + `Codex CLI`)

| Hạng mục | Agent | Bằng chứng & Kết quả |
|---|---|---|
| Checkpoint & Kiểm tra 3 lớp (Source/Bundle/EXE) | **Antigravity** | `backups/phase-6.6.7-pre-uat-fix4-r2-checkpoint/` (`66` tệp), xác minh `app.asar` FIX4. |
| Diagnostics backend, preference telemetry, `--diagnostic-profile`, `--diagnostic-disable-gpu`, `AboutSection` `buildId` | **Codex CLI** (`FIX4-R2-CODEX-DIAGNOSTICS-AND-PROFILE-ISOLATION`, `FIX4-R2-ROUND1-FIXES`) | [`fix4-r2-codex-backend.md`](../../qa/logs/fix4-r2-codex-backend.md), `lint` & `11/11` diagnostics tests PASS. |
| Lối tắt Settings, `openSettingsSection`, ép kiểu boolean `ui-store.ts`, `VinylTurntable` telemetry & Visual Review | **Antigravity** | `SettingsPage.tsx`, `ServerPage.tsx`, `ui-store.ts`, `VinylTurntable.tsx`, `fix4-r2-visual/manifest.json` (`VISUAL_APPROVED`). |
| Cross-review kỹ thuật `read-only` (2 vòng) | **Codex CLI** | [`codex-fix4-r2-review.json`](../../qa/logs/codex-fix4-r2-review.json), [`codex-fix4-r2-review-r2.json`](../../qa/logs/codex-fix4-r2-review-r2.json) — toàn bộ phát hiện đã xử lý. |
| Đóng gói & xác minh EXE thực tế | **Antigravity** | `275/275` Electron tests PASS, `fix4-r2-final-packaged-audited.json`, `fix4-r2-packaged-diagnostics-ui-e2e/verification-summary.json`. |

---

## 3. Bằng chứng Kiểm thử, Bảo toàn & SHA-256

- **Protected Scope**: `0` thay đổi đối với `connect-client.ts`, `host-service.ts`, `remote-alac-decoder.ts`, `audio-engine.ts`, `FocusMinimalLyrics.tsx`, `focus-radial-layout.ts`, `vinyl-geometry.ts`. Mã băm SHA-256 3 tệp hình học Focus Vinyl khớp 100% FIX3; `18/18` manifest phát hành cũ (gồm `FIX3` và `FIX4`) nguyên vẹn 100%.
- **Automated Validation**: `npm.cmd run lint`, `npm.cmd run build`, `npm.cmd run docs:sync -- --check`, `npm.cmd run codecs:verify`, `npm.cmd audit --omit=dev` (`0` lỗ hổng), `npm.cmd run test:electron` (**`275 PASS · 0 FAIL · 0 SKIP`** — [`fix4-r2-final-electron.log`](../../qa/logs/fix4-r2-final-electron.log)).
- **SHA-256 (`release/v1.0.0-rc.9-phase66-uat-fix.4-r2/SHA256SUMS.txt`)**:
  - `DoReMi-1.0.0-rc.9-x64-setup.exe`: `7e623fcfbf1326a72d320d4d8ff9010746d4bda36d0a400f9d238774f3fb6aef`
  - `DoReMi-1.0.0-rc.9-x64-portable.exe`: `b8f2caff633616111bb570db364f4fecadd25ce009a24e1474ccdc252c60c156`
  - `DoReMi-1.0.0-rc.9-x64-portable.zip`: `d8b17b9968e6a54477d603dd09bdd5105d1d182070b47a23baa66674df10b1ef`
  - `win-unpacked/DoReMi.exe`: `0c9f7a5d57b6001f3bd3b53d2e45ea1fe3f403d120f0369db397c39c47e2956b`
  - `win-unpacked/resources/app.asar`: `ff5dc953bb925537cd70519439000d45faa3db7107c7e1c16c1a63bbf938d31a`
