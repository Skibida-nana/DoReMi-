# NOT_IUR_R01_VALIDATION_REPORT.md — Báo cáo Kiểm chứng Toàn diện IUR-R01

**Nhánh:** `feature/nve-now-playing-redesign` (base commit `f44049f`, uncommitted IUR + IUR-R01 changes)  
**Bản Windows Stable bảo vệ:** `release/v1.0.0/` & `release/v1.1.0-not-uxr-fix1-stable-candidate/` (nguyên vẹn 100%)  
**Ngày kiểm chứng:** 18/12/2026

---

## 1. Root Cause Audit (IUR-R01-01)

| Vấn đề từ báo cáo IUR trước | Phân loại | Nguyên nhân gốc | Hành động khắc phục |
| :--- | :--- | :--- | :--- |
| Full Node Regression 111 file bị cancel | Lỗi môi trường / test harness (Node v26) | 6 file (`phase612`, `phase63`, `phase64`, `phase65`, `phase667-fix4-r3`, `phase667-fix4-transition-and-warmup`) mở server TLS/Electron giữ handle hoặc timeout dưới Host Node v26.13.1. | Chạy Full Electron Regression (cả 6 file đều PASS trong Electron 21.5s) và tách batch Node để đo đủ 105/111 file còn lại; sửa CI `release-windows.yml` dùng `npm run test:electron`. |
| Benchmark `1.0.0-dev.x` thấp hơn Stable `1.1.0` | Lỗi cấu hình kiểm thử | Chưa chọn dải version cao hơn bản Stable `1.1.0`. | Đóng gói bộ UAT mới trên dải `1.2.0-dev.1` → `1.2.0-dev.4` tại `qa/packaged/iur-r01-uat/`. |
| Thiếu `dev.yml` khi build prerelease bằng `-c.extraMetadata.version` | Lỗi cấu hình packaging | `electron-builder` dùng `package.json` (`1.0.0`) để đặt tên `.yml` là `latest.yml` nếu không truyền `-c.publish.channel`. | Tạo `scripts/iur/release-preflight.mjs` phát hiện lỗi này; truyền `-c.publish.channel=dev` (hoặc `$channel`) trong `validate-delta-update.mjs` & `release-windows.yml`. |
| `ElectronAppAdapter` lỗi `version: undefined` & `httpExecutor: null` | Lỗi sản phẩm (đã sửa) | Truyền `electron.app` trực tiếp vào `NsisUpdater` làm thiếu `.version`; truyền mock app làm `httpExecutor = null`. | Đã sửa `attachRealApp()` (truyền `undefined`) và fallback `ElectronHttpExecutor` trong `controlled-nsis-updater.ts`. |
| GitHub End-to-End thật chưa chạy | Hạng mục chưa đủ quyền/phê duyệt | Chưa push/tag hoặc publish Internal Release lên `github.com/Skibida-nana/DoReMi-`. | Ghi nhận trạng thái `NOT_RUN / BLOCKED_PENDING_PO_APPROVAL`, không dùng local HTTP thay thế để tuyên bố GitHub E2E PASS. |
| Resume Download true byte-offset | Giới hạn `electron-updater` | `NsisUpdater` dùng `GenericDifferentialDownloader` tái tạo qua Range `206` theo block, khi lỗi mạng giữa chừng sẽ restart phiên tải thay vì HTTP resume file `.exe` dở. | Ghi rõ là **Restart Download + Retry**, không gọi là True Resume PASS. |

---

## 2. Kết quả Full Regression (IUR-R01-02)

| Kiểm tra | Lệnh | Kết quả | Exit Code | Thời gian | Ghi chú |
| :--- | :--- | :--- | ---: | ---: | :--- |
| TypeScript Lint | `npm run lint` | **PASS** | 0 | 1.3s | `tsc --noEmit` 0 lỗi |
| Production Build | `npm run build` | **PASS** | 0 | 0.6s | `main`, `preload`, `renderer` + `verify-build.mjs` |
| Docs Sync | `npm run docs:sync -- --check` | **PASS** | 0 | 0.5s | Khớp `v1.0.0` |
| Codecs Verify | `npm run codecs:verify` | **PASS** | 0 | 0.5s | `manifest.json` OK |
| Electron Smoke (Dev) | `npm run smoke:electron` | **PASS** | 0 | 1.3s | `DOREMI_SMOKE_OK` |
| Packaged Smoke (`bootstrap-a` `1.2.0-dev.1`) | `npm run smoke:electron -- --exe qa/packaged/iur-r01-uat/bootstrap-a/win-unpacked/NOT.exe` | **PASS** | 0 | 1.22s | `packaged=true`, `electron=45.4.1` |
| Packaged Smoke (`v1.1.0` Stable) | `npm run smoke:electron -- --exe release/v1.1.0-not-uxr-fix1-stable-candidate/win-unpacked/NOT.exe` | **PASS** | 0 | 1.58s | Bảo toàn Stable |
| **Full Electron Regression (111 files)** | `npm run test:electron` (với `DOREMI_REAL_FFMPEG_DIR`) | **424 PASS / 4 FAIL / 14 SKIP** (442 tests) | 1 | 21.52s | 4 FAIL đều là pre-existing (2 Tauri CCA sidecar + 2 NVE `NowPlayingPage` UI refactor trước IUR). **0** lỗi liên quan IUR. |
| **Full Node Regression (111 files)** | `node scripts/run-tests-node.mjs` (theo batch) | **386 PASS / 4 FAIL / 7 SKIP** (105 files) + **6 TIMEOUT** | 1 / 124 | ~16s (105 files) | Cùng 4 pre-existing FAIL; 6 file timeout trên Host Node v26 đều **PASS** trong Electron. |
| **IUR Targeted Suite** | `npm run test:electron -- tests/iur-update-system.test.ts` | **10 PASS / 0 FAIL** | 0 | 1.1s | Toàn bộ IUR unit & policy tests |

---

## 3. Artifacts UAT Cô lập (`qa/packaged/iur-r01-uat/`)

- **Bootstrap A (`1.2.0-dev.1`):** `qa/packaged/iur-r01-uat/bootstrap-a/NOT-1.2.0-dev.1-x64-setup.exe` (`release:preflight --smoke` **PASS**)
- **Update B (`1.2.0-dev.2`):** `qa/packaged/iur-r01-uat/update-b/NOT-1.2.0-dev.2-x64-setup.exe` (`release:preflight --smoke` **PASS**)
- **Update C (`1.2.0-dev.3`):** `qa/packaged/iur-r01-uat/update-c/NOT-1.2.0-dev.3-x64-setup.exe` (`release:preflight --smoke` **PASS**)
- **Scenario C (`1.2.0-dev.4`):** `qa/packaged/iur-r01-uat/scen-c-native/NOT-1.2.0-dev.4-x64-setup.exe` (`release:preflight --smoke` **PASS**)
