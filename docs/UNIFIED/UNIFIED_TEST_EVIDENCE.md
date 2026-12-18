# UNIFIED TEST EVIDENCE (R19)

| Kiểm thử | Lệnh / Script | Kết quả thực tế |
| :--- | :--- | :--- |
| TypeScript Check | `npm run lint` | **PASS** (exit 0) |
| Vite + Electron Build | `npm run build` | **PASS** (exit 0, `verify-build` OK) |
| NRC04 Worker Build | `npx electron-vite build --config electron.vite.nrc04.config.ts` | **PASS** (exit 0) |
| Targeted R18/R19 Tests | `npx tsx --test tests/ner-r18-fix1.test.ts tests/r19-playback-recovery.test.ts` | **8 PASS / 0 FAIL** |
| Focus Vinyl Geometry | `npx tsx --test tests/nve-imp03-04-integration.test.ts tests/circular-progress.test.ts` | **19 PASS / 0 FAIL** |
| Rust Native Core | `cargo test --manifest-path native/Cargo.toml --locked` | **PASS** (exit 0, warning only) |
| Full Node Suite (FFmpeg) | `node scripts/run-tests-node.mjs` | **462 PASS / 4 FAIL / 14 SKIPPED** (480 total, 36.30s; 4 FAIL là pre-existing R17 baseline: `RFE-FIX-01`, `Phase 4.3A–H`, `Phase 6.1.1 BUG-01`, `FIX1-05`) |
| Full Electron Suite (FFmpeg) | `npm run test:electron` | **462 PASS / 4 FAIL / 14 SKIPPED** (480 total, 22.45s; 0 FFmpeg ENOENT, cùng 4 pre-existing R17 baseline) |
| Electron Interactive & Visual QA | `scripts/unified/r19-verify-all.cjs` | **PASS** (`standard`, `focus`, `orbital` tương tác thật + 9 ảnh `01..09` trong `qa/logs/r19-visual/`) |
| Packaged Deps Verification | `node scripts/unified/verify-packaged-deps.mjs release/not-v1.2.0-unified-uat-r19/win-unpacked` | **PASS** (`PACKAGED_DEPS_OK qrLen=1398`) |
| Packaged Smoke Test | `DOREMI_SMOKE_TEST=1` | **PASS** (`SMOKE_EXIT: 0`, `ok: true`, `isPackaged: true`, `hasApi: true`, `rootChildCount: 2`) |
| Product Owner Physical UAT | `Launch-NOT-UNIFIED-UAT.cmd` | **NOT_RUN** |
