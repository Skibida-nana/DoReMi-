# NOT_DELTA_UPDATE_BENCHMARK.md — Kết quả Đo lường Differential Update (IUR-R01)

**Ngày đo:** 18/12/2026  
**Công cụ đo:** `scripts/iur/validate-delta-update.mjs` + `scripts/iur/delta-electron-runner.mjs` (Electron `net` + HTTP `206 Partial Content` single-range server mô phỏng GitHub CDN)  
**Bộ cài UAT:** `1.2.0-dev.1`, `1.2.0-dev.2`, `1.2.0-dev.3`, `1.2.0-dev.4` (cao hơn Windows Stable `1.1.0`) trong `qa/packaged/iur-r01-uat/`.

---

## 1. Bảng kết quả thực tế (Measured Results)

Công thức: $\text{Savings (\%)} = \left(1 - \frac{\text{Total Network Bytes}}{\text{Full Installer Bytes}}\right) \times 100$

| Kịch bản | Nguồn → Đích | Full Installer (Bytes) | `.exe` Range Tải về (Bytes) | Overhead `.blockmap` + `.yml` (Bytes) | Tổng Network Bytes | Số Range Requests | Tiết kiệm (%) | Thời gian | Khớp SHA-256 gốc |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| **Scenario A** (Small UI/Bundle Change) | `1.2.0-dev.1` → `1.2.0-dev.2` | 135,358,718 | 3,674,167 | 284,374 | **3,958,541** (~3.78 MiB) | 12 | **97.08%** | 1,190 ms | **PASS** (100% match) |
| **Scenario B** (Incremental TS/Main Change) | `1.2.0-dev.2` → `1.2.0-dev.3` | 135,358,666 | 3,615,780 | 284,805 | **3,900,585** (~3.72 MiB) | 12 | **97.12%** | 1,317 ms | **PASS** (100% match) |
| **Scenario E** (Skipped Version) | `1.2.0-dev.1` → `1.2.0-dev.3` | 135,358,666 | 3,704,094 | 284,884 | **3,988,978** (~3.80 MiB) | 12 | **97.05%** | 1,243 ms | **PASS** (100% match) |
| **Scenario C** (Simulated 4 MiB Native Binary Change) | `1.2.0-dev.3` → `1.2.0-dev.4` | 139,556,784 | 9,798,641 | 290,009 | **10,088,650** (~9.62 MiB) | 10 | **92.77%** | 1,246 ms | **PASS** (100% match) |
| **Scenario D** (Major Electron/FFmpeg Runtime Change) | — | — | — | — | — | — | — | — | **NOT_RUN** (Nâng cấp runtime lớn sẽ thay đổi phần lớn block, nên xác nhận Full Update) |

---

## 2. Kết quả Kiểm chứng Fallback & Bảo mật

| Kịch bản | Kết quả thực tế | Bytes `.exe` tải trước xác nhận |
| :--- | :--- | ---: |
| **Fallback F1 — Missing Installer Cache** | `requiresFullUpdateConfirmation=true`, `fallbackReason="missing-installer-cache"` | **0 B** |
| **Fallback F2 — Missing Blockmap → Confirmed Full Update** | `requiresFullUpdateConfirmation=true` → sau xác nhận tải `135,358,718 B` (`mode="full"`, `sha512Verified=true`, SHA-256 100% match) | **0 B** (sau xác nhận: 135.36 MB) |
| **Fallback F3 — Mid-Flight Corrupt `installer.exe`** | `DifferentialFallbackRequiredError` (`fallbackReason="differential-failed"`), chặn silent fallback | **0 B** |
| **Security S1 — Channel Isolation** | `1.2.0-dev.2` bị từ chối trên kênh `stable` (`blocked=true`) | **0 B** |
| **Security S2 — Downgrade Prevention** | `1.2.0-dev.3` → `1.2.0-dev.2` bị chặn (`blocked=true`) | **0 B** |
