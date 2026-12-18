# UNIFIED CURRENT STATE

- **Sản phẩm**: NỐT v1.2.0 UNIFIED
- **Giai đoạn hiện tại**: **R19 Complete — UAT-R19 Candidate Packaged (Chờ Product Owner Physical UAT)**
- **Nhánh**: `feature/not-v1.2.0-unified`
- **Các bản được bảo vệ nguyên vẹn**: Windows v1.0.0 Stable, Windows v1.1.0 Stable, UAT-R15 (12/12 PASS), UAT-R16, UAT-R17, UAT-R18 (`PARTIAL_PASS`).
- **Ứng viên hiện tại**: `release/not-v1.2.0-unified-uat-r19/`
- **Trạng thái kiểm thử**:
  - `npm run lint`: PASS
  - `npm run build` + `electron.vite.nrc04.config.ts`: PASS
  - `tests/ner-r18-fix1.test.ts` + `tests/r19-playback-recovery.test.ts`: 8/8 PASS
  - `cargo test --manifest-path native/Cargo.toml --locked`: PASS
  - Full Node (`scripts/run-tests-node.mjs` với FFmpeg): `462 PASS / 4 FAIL (pre-existing R17 baseline) / 14 SKIPPED / 0 TIMEOUT`
  - Full Electron (`npm run test:electron` với FFmpeg): `462 PASS / 4 FAIL (pre-existing R17 baseline) / 14 SKIPPED / 0 TIMEOUT`
  - Electron Visual & Interactive QA (`scripts/unified/r19-verify-all.cjs`): PASS (9/9 ảnh `qa/logs/r19-visual/01..09`)
  - Packaged Smoke (`DOREMI_SMOKE_TEST=1`) & `verify-packaged-deps.mjs`: PASS (`qrLen=1398`, `exit=0`)
  - Product Owner Physical UAT: `NOT_RUN`
