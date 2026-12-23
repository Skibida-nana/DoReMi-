# NOT_IUR_R02_FIX1_ROOT_CAUSE_REPORT.md — Phân tích Nguyên nhân Gốc (FIX1)

**Ngày:** 18/12/2026  
**Nhánh hiện tại (FIX1):** `feature/not-v1.2.0-unified-iur` (từ `c25de13` + R12..R19 + IUR)  
**Artifact FIX1:** `qa/packaged/iur-r02-fix1-uat/fix1-dev5/` (`1.2.0-dev.5`, tag `v1.2.0-dev.5`)

---

## 1. Xác định Baseline & Provenance (FIX1-01)

| Thành phần | Giá trị xác minh |
| :--- | :--- |
| **Approved Baseline (gần nhất)** | `G:\NOT_WINDOWS_V1.2.0_UNIFIED` · nhánh `feature/not-v1.2.0-unified` (`c25de13` + R12..R19 working tree, **R19 Complete — UAT-R19**, `qa/logs/r19-visual/01..09` PASS, `UNIFIED_R19_FINAL_REPORT.md`) |
| **Phiên bản đóng gói cũ gây regression** | `1.2.0-dev.1`, `1.2.0-dev.2`, `1.2.0-dev.3` — đóng gói từ nhánh `feature/nve-now-playing-redesign` (`f44049f`, `NVE-IMP-05-FIX7`) |
| **Nguyên nhân gốc 100%** | **Sai nhánh gốc (Branch/Baseline Mismatch):** `f44049f` là bản `NVE-FIX7` cũ hơn, chưa hợp nhất **ECU19 + UNIFIED R9..R19** (nơi chứa `HybridWaveformSeekBar`, R19 260-bar Focus Vinyl & 360° Orbital Spectrum, Multi-window System Theme sync, Google Drive, Year Recap, `electron.vite.nrc04.config.ts`). |
| **Thiếu sót đóng gói thứ cấp đã phát hiện** | `npm run build` ban đầu chỉ chạy `electron-vite build` (thiếu `electron-vite build --config electron.vite.nrc04.config.ts` cho `nrc15b-analyzer-worker.js` & `nrc04-worker.js`) và `electron-builder.yml` chưa copy `native/target/nrc04/addon.node`. Đã sửa triệt để ở `1.2.0-dev.5`. |

---

## 2. Cơ chế phòng ngừa tái diễn (FIX1-10)
- `npm run build` bắt buộc chạy cả `electron-vite build` lẫn `electron-vite build --config electron.vite.nrc04.config.ts` + `verify-build.mjs`.
- `scripts/iur/release-preflight.mjs` bắt buộc kiểm tra `win-unpacked/resources/nrc04/addon.node`, `app.asar`, `app-update.yml`, `.blockmap`, `dev.yml`/`latest.yml`, và xuất `build-provenance.json` (ghi commit SHA, branch, SHA-256 từng artifact).
- `tests/fix1-protected-parity.test.ts` khóa tự động `HybridWaveformSeekBar`, `NveSpectrumCanvas`, System Theme, Google Drive, Year Recap, IUR UpdateService và `addon.node`.
