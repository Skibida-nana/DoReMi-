# NOT_BUILD_ARTIFACT_PARITY_REPORT.md — Báo cáo Đồng nhất Build & Artifact (`dev.5`)

- **Development Build (`out/`):** `npm run build` chạy cả `electron-vite build` + `electron-vite build --config electron.vite.nrc04.config.ts` + `verify-build.mjs`.
- **Packaged Full Installer (`1.2.0-dev.5`):** `qa/packaged/iur-r02-fix1-uat/fix1-dev5/NOT-1.2.0-dev.5-x64-setup.exe` (`135,935,503 B`)
  - Vượt qua `scripts/iur/release-preflight.mjs --smoke` (xác minh `app.asar`, `nrc04/addon.node`, `app-update.yml`, `.blockmap` v2, `dev.yml` SHA-512, `NOT.exe` smoke exit 0).
  - Xuất kèm `qa/packaged/iur-r02-fix1-uat/fix1-dev5/build-provenance.json`.
- **Delta Updated Application (`1.2.0-dev.4 → 1.2.0-dev.5` & `1.2.0-dev.1 → 1.2.0-dev.5`):**
  - Tải trực tiếp từ `https://github.com/Skibida-nana/DoReMi-/releases/tag/v1.2.0-dev.5`.
  - Tái tạo artifact đạt **`reconstructedMatchesOriginalSha256: true`** (khớp từng byte SHA-256 với `NOT-1.2.0-dev.5-x64-setup.exe` của Full Installer!).
