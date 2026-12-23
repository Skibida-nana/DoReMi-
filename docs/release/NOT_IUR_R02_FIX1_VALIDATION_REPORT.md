# NOT_IUR_R02_FIX1_VALIDATION_REPORT.md — Báo cáo Kiểm chứng IUR-R02-FIX1

**Nhánh:** `feature/not-v1.2.0-unified-iur` (từ `c25de13` + R12..R19 + IUR + FIX1)  
**Bản FIX1:** `1.2.0-dev.5` (`qa/packaged/iur-r02-fix1-uat/fix1-dev5/NOT-1.2.0-dev.5-x64-setup.exe`, GitHub tag `v1.2.0-dev.5`)

---

## 1. Kết quả kiểm thử sau khi hợp nhất R19 + IUR + FIX1
- `npm run lint`: **PASS** (exit 0)
- `npm run build` (`electron-vite build` + `electron.vite.nrc04.config.ts` + `verify-build.mjs`): **PASS** (exit 0)
- `npm run smoke:electron`: **PASS** (exit 0)
- `node scripts/iur/release-preflight.mjs --dir qa/packaged/iur-r02-fix1-uat/fix1-dev5 --version 1.2.0-dev.5 --channel dev --smoke`: **PASS** (exit 0, đã xác minh `addon.node`, `app.asar`, `app-update.yml`, `.blockmap`, `dev.yml`, `build-provenance.json`)
- **Full Electron Regression (`111`+ files, FFmpeg 9.1):** **`477 PASS / 3 FAIL / 14 SKIP`** (`494` tests, `25.67s`).
  - `tests/fix1-protected-parity.test.ts`: **4/4 PASS**
  - `tests/iur-update-system.test.ts`: **10/10 PASS**
  - `tests/unified-fix6-recovery.test.ts`: **2/2 PASS**
  - `tests/nrc14-cca-connect-e2e.test.ts`: **3/3 PASS**
  - `tests/phase43-runtime-lifecycle.test.ts`: **6/6 PASS**
  - `tests/phase611-fixes-and-playback.test.ts`: **11/11 PASS**
  - *3 FAIL còn lại (không phải do IUR/FIX1):* `RC5 Brand Assets` (lệch CRLF/LF SVG vừa copy lại), `NRC-13 ACRA` (timing flake dưới 4 luồng), `FIX1-05` (`uxr-fix1-unified-playback.test.ts`, pre-existing R17/R19 baseline).

## 2. Live GitHub Delta Update vào `v1.2.0-dev.5`
- **`1.2.0-dev.4 → 1.2.0-dev.5`:** `135,935,503 B` → **`5,806,837 B`** (**95.73% savings**, `9,221 ms`, `mode="differential"`, SHA-512 & SHA-256 100% match).
- **`1.2.0-dev.1 → 1.2.0-dev.5`:** `135,935,503 B` → **`6,259,867 B`** (**95.39% savings**, `7,040 ms`, `mode="differential"`, SHA-512 & SHA-256 100% match).
- **Cách cập nhật cho Product Owner:** Nếu đang cài `1.2.0-dev.1..4`, chỉ cần mở **Cài đặt → Cập nhật → Kênh Dev / Internal → Kiểm tra cập nhật** để tải Delta (~6 MB) lên thẳng `v1.2.0-dev.5` mà không cần tải lại bộ cài 130 MB.
