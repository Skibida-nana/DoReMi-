# NOT_IUR_LIVE_GITHUB_E2E_REPORT.md — Bằng chứng Live GitHub Releases Delta Update E2E

**Repository:** `https://github.com/Skibida-nana/DoReMi-` (`Public`, kênh `dev` Pre-release)  
**Target Commitish:** `f44049f5934db19752ba7de41342bae0d27821a3`  
**Script kiểm chứng:** `scripts/iur/live-github-e2e.mjs` (dùng `WindowsUpdateProvider` với `GitHubProvider` thật, không `feedOverride`)

---

## 1. Các GitHub Dev Pre-releases đã phát hành cho UAT
- **Bootstrap A (`v1.2.0-dev.1`):** `https://github.com/Skibida-nana/DoReMi-/releases/tag/v1.2.0-dev.1`
  - Assets: `NOT-1.2.0-dev.1-x64-setup.exe`, `NOT-1.2.0-dev.1-x64-setup.exe.blockmap`, `dev.yml`, `SHA256SUMS.txt`
- **Update B (`v1.2.0-dev.2`):** `https://github.com/Skibida-nana/DoReMi-/releases/tag/v1.2.0-dev.2`
  - Assets: `NOT-1.2.0-dev.2-x64-setup.exe`, `NOT-1.2.0-dev.2-x64-setup.exe.blockmap`, `dev.yml`, `SHA256SUMS.txt`
- **Update C (`v1.2.0-dev.3`):** `https://github.com/Skibida-nana/DoReMi-/releases/tag/v1.2.0-dev.3`
  - Assets: `NOT-1.2.0-dev.3-x64-setup.exe`, `NOT-1.2.0-dev.3-x64-setup.exe.blockmap`, `dev.yml`, `SHA256SUMS.txt`

---

## 2. Kết quả Live GitHub Delta Update E2E (Measured from GitHub CDN)

| Chuyển tiếp | GitHub Tag | Full Installer (Bytes) | `.exe` Delta Tải thực tế (Bytes) | Tiết kiệm (`.exe` vs Full) | Thời gian | Mode | SHA-512 | Khớp SHA-256 gốc |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- | :--- | :--- |
| **`1.2.0-dev.1` → `1.2.0-dev.2`** | `v1.2.0-dev.2` | 135,358,718 | **3,674,166** (~3.50 MiB) | **97.29%** | 9,887 ms | `differential` | **PASS** | **PASS (100% match)** |
| **`1.2.0-dev.2` → `1.2.0-dev.3`** (Liên tiếp) | `v1.2.0-dev.3` | 135,358,666 | **3,615,779** (~3.45 MiB) | **97.33%** | 5,277 ms | `differential` | **PASS** | **PASS (100% match)** |
| **`1.2.0-dev.1` → `1.2.0-dev.3`** (Vượt phiên bản) | `v1.2.0-dev.3` | 135,358,666 | **3,704,093** (~3.53 MiB) | **97.26%** | 9,286 ms | `differential` | **PASS** | **PASS (100% match)** |

> *Ghi chú:* Ngoài số bytes `.exe` Range ở bảng trên, mỗi lần kiểm tra có thêm ~284 KiB metadata (`dev.yml` + `.blockmap`). Tổng tỷ lệ tiết kiệm gồm cả metadata đạt **~97.05%–97.12%**.
