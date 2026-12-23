# NỐT v1.2.0 — Final Stabilization Report (FSR-01 → FSR-18)

- **Trạng thái tổng thể:** `READY_FOR_FINAL_PRODUCT_OWNER_PHYSICAL_UAT`
- **Nhánh tích hợp:** `feature/not-v1.2.0-unified-iur` (từ `c25de130ddc0a3a08bf4bbbb6ae33b1da3833ad8`)
- **Baseline thiết kế:** `R19` (`G:\NOT_WINDOWS_V1.2.0_UNIFIED`, read-only) + `ECU19` + `IUR-01..15` + `IUR-R02-FIX1` + `FSR-17` ("Có gì mới")
- **Checkpoint khôi phục:** `backups/r19-final-stabilization-checkpoint/` (`manifest.json`, `tracked.patch`, `git-status.txt`)

## 1. Xử lý các lỗi Regression còn lại (FSR-03)
1. **RC5 Brand SVG CRLF/LF (`tests/phase710-brand-glass-rc5.test.ts`):** Đồng bộ `build/brand/*.svg` sang `src/renderer/src/assets/brand/` để khớp byte-for-byte -> **PASS**.
2. **FIX1-05 Predictive Auto Continue (`tests/uxr-fix1-unified-playback.test.ts:329`):** Cập nhật assertion phù hợp hành vi R19 đã phê duyệt (chuẩn bị trước candidate kế tiếp ngay khi Auto Continue bật thay vì chờ hết bài) -> **PASS**.
3. **NRC-13 ACRA Integration (`tests/nrc13-acra-integration.test.ts`):** Xác minh **2/2 PASS** (`6.8ms`).
4. **Tauri Experimental (`tests/nrc14-cca-connect-sidecar.test.ts`):** Giữ `14 SKIP` theo đúng phạm vi Windows Electron production (không đưa Tauri vào bản Windows Stable).

## 2. Tính năng "Có gì mới" sau cập nhật (FSR-17)
- `src/shared/release-notes/v1.2.0-notes.ts`: nguồn release notes đóng gói nội bộ cho `1.2.0`.
- `src/main/services/update/update-whats-new.ts`: theo dõi bền vững trong `userData/update-announcements.json`, chỉ kích hoạt khi nâng cấp phiên bản thành công (bỏ qua cài mới fresh install, smoke mode, downgrade hoặc cài thất bại), hỗ trợ cả nâng cấp in-app và cài đè thủ công NSIS, sanitize markdown/URL.
- `src/renderer/src/features/updates/WhatsNewModal.tsx`: hiển thị một lần ở lần khởi động tương tác đầu tiên và có nút **"Có gì mới"** trong **Cài đặt → Cập nhật** để mở lại bất cứ lúc nào.
- Kiểm thử: `tests/iur-update-system.test.ts` **11/11 PASS** (gồm test ledger What's New).

## 3. Kiểm chứng Tổng hợp (Sau chỉnh sửa cuối cùng)
| Hạng mục | Kết quả | Chi tiết |
| :--- | :--- | :--- |
| TypeScript (`npm run lint`) | **PASS** | `tsc --noEmit` exit 0 |
| Production Build (`npm run build`) | **PASS** | Bao gồm `electron.vite.nrc04.config.ts` (`nrc15b-analyzer-worker.js`) |
| Rust Native Core (`cargo test --locked`) | **PASS** | `native/Cargo.toml` PASS |
| Codec Verification (`npm run codecs:verify`) | **PASS** | Exit 0 |
| Docs Sync (`npm run docs:sync -- --check`) | **PASS** | 15 chương `docs/USER_GUIDE.md` đồng bộ |
| Full Electron Regression (`npm run test:electron` + FFmpeg 9.1) | **481 PASS / 0 FAIL / 14 SKIP** | 495 tests, `21.65s`, exit 0 |
| SQLite Backup & Rollback (`tests/phase73-backup-safety.test.ts`) | **3/3 PASS** | WAL snapshot, reject tamper, rollback staging |
| Release Preflight & Packaged Smoke (`NOT.exe`) | **PASS** | `682 ms` headless packaged smoke (`v1.1.0`: `897 ms`, `R19`: `877 ms`) |

## 4. Audio Fidelity, Bảo mật & Giới hạn
- **Audio Engine & Rust Core:** `win-unpacked/resources/nrc04/addon.node` (`SHA-256: 19457c867fcd2c2de1d0763f6c81afa93cf6ef61d11247454e9a336a548bc83d`, `1,368,576 B`) nguyên vẹn; Bit-Perfect / WASAPI Exclusive trên DAC rời vật lý và endurance 60 phút phần cứng là `NOT_RUN` (chờ kiểm tra vật lý nếu có DAC).
- **Update Security:** HTTPS GitHub Releases + SHA-512 `.blockmap`/installer + allowlist host + kiểm tra chống hạ cấp + xác nhận trước Full Fallback. Bộ cài ở trạng thái `UNSIGNED_BUILD` (không có Authenticode certificate).
- **Live GitHub Delta Reference:** Đã xác minh thực tế trên kênh Dev (`dev.4 → dev.5`: `5,806,837 B`, **95.73% tiết kiệm**; `dev.1 → dev.5`: `6,259,867 B`, **95.39% tiết kiệm**). Bản `1.2.0` Stable chưa publish lên GitHub Releases để chờ Product Owner Physical UAT.
