# UNIFIED R18 vs R19 — Performance & Regression Comparison

## 1. So sánh kiến trúc vận hành
| Hạng mục | UAT-R18 | UAT-R19 |
| :--- | :--- | :--- |
| Waveform thanh tua gọn (Floating / Desktop Mini) | Động theo `liveBands` (polling 80ms + rAF 60fps) | **Static Track Waveform** (chỉ vẽ lại khi tiến trình/hover/bài hát đổi) |
| Background Throttling trên Mini Window | Bật/tắt `setBackgroundThrottling(false/true)` | Không còn cần override background throttling |
| Tương tác điều khiển 3 chế độ (`Standard` / `Focus` / `Orbital`) | `PARTIAL_PASS` (báo cáo lỗi không bấm được) | **PASS trên Electron QA** (`optionsOpen`, `repeatUpdated="one"`, `quickEqToggled`, `queueOpen`, `specToggled`) |
| Focus Vinyl External Spectrum | `160` thanh, `maxExtendPx: 56` | `260` thanh (`136` power-saver), `lineWidth: 2.8`, `maxExtendPx: 84` |

## 2. Kết quả kiểm thử tự động
- **TypeScript (`npm run lint`)**: PASS (`0` lỗi).
- **Build (`npm run build` + `electron.vite.nrc04.config.ts`)**: PASS.
- **Rust (`cargo test --manifest-path native/Cargo.toml --locked`)**: PASS (`32 PASS / 0 FAIL / 3 IGNORED` — theo cấu hình locked của workspace).
- **Full Node Regression (`scripts/run-tests-node.mjs`, có FFmpeg)**: `480` tests — **462 PASS / 4 FAIL (pre-existing R17 baseline: `RFE-FIX-01`, `Phase 4.3A–H`, `Phase 6.1.1 BUG-01`, `FIX1-05`) / 14 SKIPPED / 0 TIMEOUT** (`36.30s`).
- **Full Electron Regression (`npm run test:electron`, có FFmpeg)**: `480` tests — **462 PASS / 4 FAIL (cùng 4 pre-existing R17 baseline) / 14 SKIPPED / 0 TIMEOUT** (`22.45s`), đã loại bỏ hoàn toàn 8 lỗi `FFmpeg ENOENT` của R17 (`436 PASS / 12 FAIL`).
- **Packaged Dependencies (`verify-packaged-deps.mjs`)**: `PACKAGED_DEPS_OK qrLen=1398`.
- **Packaged Smoke (`DOREMI_SMOKE_TEST=1`)**: `SMOKE_EXIT: 0`, `ok: true`, `isPackaged: true`, `hasApi: true`, `rootChildCount: 2`.
