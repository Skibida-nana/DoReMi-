# NOT_IUR_R02_FINAL_REPORT.md — Báo cáo Tổng kết IUR-R02 FINAL

**Nhánh:** `feature/nve-now-playing-redesign` (base commit `f44049f`)  
**Ngày hoàn tất:** 18/12/2026  
**Trạng thái:** `IUR_R02_TECHNICAL_VALIDATION_COMPLETE` · `LIVE_GITHUB_DELTA_E2E_PASS` · `READY_FOR_PO_FINAL_PHYSICAL_UAT`  
**Bản Windows Stable bảo vệ:** `release/v1.0.0/` & `release/v1.1.0-not-uxr-fix1-stable-candidate/` (nguyên vẹn 100%)

---

## 1. Tóm tắt các hạng mục hoàn thành trong IUR-R02

1. **Xử lý dứt điểm 4 test FAIL (`IUR-R02-01`):**
   - `tests/nrc14-cca-connect-e2e.test.ts` (2 FAIL `spawnSync ffmpeg ENOENT`): cập nhật `resolveFfmpegBin()` hỗ trợ `DOREMI_REAL_FFMPEG_DIR` → **3/3 PASS**.
   - `tests/phase43-runtime-lifecycle.test.ts` (1 FAIL `/key="hdr-exit-focus"/`): cập nhật assertion theo `btn-mode-standard` / `btn-mode-focus` của NVE `02eb8c2` → **6/6 PASS**.
   - `tests/phase611-fixes-and-playback.test.ts` (1 FAIL `lineHeight >= 1.24`): đồng bộ với `title-typography.ts` (`1.22` cho 35–54 ký tự) của NVE `02eb8c2` → **11/11 PASS**.
2. **Điều tra 6 Node Timeout (`IUR-R02-02`):**
   - Cả 6 file (`phase612-remote-playback-e2e`, `phase63-remote-playback-e2e`, `phase64-playback-handover-e2e`, `phase65-physical-uat-regressions`, `phase667-fix4-r3-lyrics-layout`, `phase667-fix4-transition-and-warmup`) **KHÔNG bị treo**; tất cả đều **PASS (`EXIT=0`)** trên Host Node v26.13.1 khi chạy đủ thời gian (`4.86s–20.58s` mỗi file) và **PASS** trong Full Electron Regression (`24.63s` tổng cho cả 111 file).
3. **Full Electron Regression (`IUR-R02-10`):**
   - `npm run test:electron` (111 files, `DOREMI_REAL_FFMPEG_DIR`): **`428 PASS / 0 FAIL / 14 SKIP`** (`442` tests, `24.63s`, `EXIT=0`).
4. **Live GitHub Releases Dev Pre-release & End-to-End Delta Update (`IUR-R02-03..05`):**
   - Đã publish 3 bản **Dev Pre-release** (`prerelease: true`, `draft: false`, kênh `dev`) lên `Skibida-nana/DoReMi-`: `v1.2.0-dev.1`, `v1.2.0-dev.2`, `v1.2.0-dev.3`.
   - Đã chạy **Live GitHub E2E thật** bằng `WindowsUpdateProvider` (không dùng `feedOverride`):
     - `1.2.0-dev.1 → 1.2.0-dev.2`: tải **`3,674,166 B`** / `135,358,718 B` (**97.29% savings**), SHA-512 & SHA-256 khớp 100%.
     - `1.2.0-dev.2 → 1.2.0-dev.3` (cập nhật liên tiếp): tải **`3,615,779 B`** / `135,358,666 B` (**97.33% savings**), SHA-512 & SHA-256 khớp 100%.
     - `1.2.0-dev.1 → 1.2.0-dev.3` (vượt phiên bản): tải **`3,704,093 B`** / `135,358,666 B` (**97.26% savings**), SHA-512 & SHA-256 khớp 100%.
5. **Release Preflight & Contract (`IUR-R02-12`):**
   - `release:preflight --smoke` **PASS** trên cả 3 bản `1.2.0-dev.1`, `1.2.0-dev.2`, `1.2.0-dev.3`.
   - Đã hoàn thiện [`NOT_FUTURE_RELEASE_CONTRACT.md`](./NOT_FUTURE_RELEASE_CONTRACT.md) và [`NOT_IUR_FINAL_PHYSICAL_UAT.md`](./NOT_IUR_FINAL_PHYSICAL_UAT.md).

---

## 2. Giới hạn được chấp nhận (Known Limitations)
- `UNSIGNED_BUILD`: Chưa có chứng chỉ Authenticode thương mại; sử dụng HTTPS + GitHub host allowlist + SHA-512 verification (chưa có cryptographic publisher signing ở cấp HĐH).
- Download recovery dùng **restart + retry** (không triển khai true byte-offset HTTP file resume riêng).
- **Physical UAT trên máy Product Owner** (`NOT_IUR_FINAL_PHYSICAL_UAT.md`) là cổng cuối cùng trước khi đóng hoàn toàn workstream IUR.
