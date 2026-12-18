# UNIFIED_FULL_REGRESSION_REPORT.md — NỐT v1.2.0 UNIFIED-FIX4

## Summary
- Enumerated all **119** `tests/*.test.ts` files in `G:\NOT_WINDOWS_V1.2.0_UNIFIED\tests\` in 8 bounded batches of up to 15 files each.
- Identified the exact root cause of the R12 full-suite timeout: `tests/phase667-fix4-transition-and-warmup.test.ts` (Batch 6) exits with code `124` (timeout). All other 14 files in Batch 6 passed (`53 PASS / 0 FAIL`).
- Batches 1–3 passed with `0` failures (`72 + 46 + 30 = 148 PASS`).
- Remaining `10` failures across Batches 4, 5, 7, 8 are in legacy Tauri Sidecar (`Group A..H`, `RFE-FIX-01`), `NRC-15B` addon, `Phase 4.3A–H`, `Phase 6.1.1 BUG-01`, `W11-B0` backup/restore, and `FIX1-05` (`all` scope auto-continue).
