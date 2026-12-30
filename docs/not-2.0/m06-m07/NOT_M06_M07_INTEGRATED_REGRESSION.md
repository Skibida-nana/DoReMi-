# NOT_M06_M07_INTEGRATED_REGRESSION

## 1. Kết quả kiểm thử tự động (Sau lần sửa cuối)
- **Windows TypeScript (`npm run lint`):** `PASS` (0 lỗi).
- **Windows TS Regression (`npx tsx --test` 7 suites):** `39/39 PASS` (`lyrics-normalization-ux01`, `adaptive-artwork-theme-ux10`, `windows-visualizer-continuity-ux11`, `m07-moments-and-gates`, `m07-adaptive-library`, `playback-lyrics-visualizer-r01-r02-r06`, `stable-visualizer-and-disc-center`).
- **Windows Rust (`cargo test --workspace`):** `PASS` toàn bộ workspace (`not-audio`, `not-connect`, `not-core`, `not-storage` gồm `m04_migration_and_backup` v16 & `m07_moments_and_identity`, `not-windows`, `not-windows-audio`).
- **Windows Packaged Smoke & Isolation Guard:** `NOT_M03_TAURI_SMOKE_OK` (`412.35 ms`), Isolation Guard chặn `%APPDATA%\Lossless Player\` (`ISOLATION_VIOLATION`).
- **Stable v1.2.0 Protection:** `release/v1.2.0/win-unpacked/NOT.exe` SHA-256 `E32CE88968C3C83EF9B1B4173A8B9CEAF1543D9A8A4679D79B13397F450B552E` (nguyên vẹn 100%).
- **Android TypeScript (`npm run lint`):** `PASS` (0 lỗi).
- **Android TS Regression (`npx tsx --test` 8 suites):** `39/39 PASS`.
- **Android Gradle (`testDebugUnitTest assembleDebug`):** `31/31 PASS`, `BUILD SUCCESSFUL` (`versionCode = 10118`).

## 2. Ánh xạ Checklist X01–X08
| ID | Trạng thái | Ghi chú |
|---|---|---|
| X01 | `PASS (Unit/UI)` / `NOT_RUN (Physical)` | Moments UI & bridge wired behind gate |
| X02 | `PASS (Rust/Kotlin)` / `NOT_RUN (Physical)` | CRUD, tombstone, duration check |
| X03 | `PASS (Rust/Kotlin)` / `NOT_RUN (Physical)` | Host `/api/v1/moments/sync` & LWW tombstone merge |
| X04 | `PASS (TS)` / `NOT_RUN (Physical)` | `mergeVerifiedExactCopies` exact SHA-256 |
| X05 | `PASS (TS)` / `NOT_RUN (Physical)` | `resolveAdaptivePlaybackSource` Local-first & Host fallback |
| X06 | `PASS (TS)` / `NOT_RUN (Physical)` | Revoked Host fail-closed, queue/playlist preserved |
| X07 | `NOT_RUN (Validation Pending)` | Xem `NOT_M07_FEATURES_VALUE_TEST.md` |
| X08 | `PASS` | Default OFF, `FEATURE_DISABLED` / `403`, data preserved |
