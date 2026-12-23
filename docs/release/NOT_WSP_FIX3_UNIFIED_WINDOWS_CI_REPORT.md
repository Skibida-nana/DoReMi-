# NỐT v1.2.0 — WSP-FIX3 UNIFIED WINDOWS CI REPORT

## A. Confirmed Root Cause
- Repository has two Windows workflows: `.github/workflows/release-windows.yml` and `.github/workflows/build-windows.yml`.
- WSP-FIX2 updated `release-windows.yml` to use `npm run verify:sqlite`, but `build-windows.yml` still contained the obsolete inline PowerShell probe (`$electronExe = "node_modules\electron\dist\electron.exe"` / `throw "better-sqlite3 still failed to load in Electron after rebuild."`).

## B. Corrective Changes & Consistency Guard
- Updated `.github/workflows/build-windows.yml` to replace the 36-line inline PowerShell probe with `npm run verify:sqlite` (`scripts/verify-electron-sqlite.mjs`).
- Added `tests/ci-workflow-consistency.test.ts` to enforce:
  - Both `build-windows.yml` and `release-windows.yml` use `npm run verify:sqlite`, `npm run ensure:electron`, `npm run doctor`, `npm run lint`, and `npm run build`.
  - Neither workflow contains obsolete inline `$electronExe` / `SQLITE_ELECTRON_ABI_OK` probes.
  - `build-windows.yml` never publishes GitHub Releases; `release-windows.yml` gates Draft Release creation to tag-triggered runs.

## C. Local Verification
- `npm run verify:sqlite`: **PASS** (`BETTER_SQLITE3_ELECTRON_OK`)
- `npm run lint`: **PASS** (`0` errors)
- `npm run test:electron -- tests/ci-workflow-consistency.test.ts tests/phase710-brand-glass-rc5.test.ts`: **7/7 PASS**

## D. Baseline Protection & GitHub Actions Status
- Approved tag `v1.2.0` (`daf090173104ec2b513994eafcfd6d4a78d41f42`) and `release/v1.2.0/` artifacts remain **100% untouched**.
- Draft Release ID `488170531` remains **Draft** (`STABLE_DRAFT_READY`).
- **GitHub Actions**: `NOT_RUN` from local CLI (`gh` CLI not installed). Trigger both **Build Windows** and **Release Windows (Draft)** via `workflow_dispatch` on `feature/not-v1.2.0-unified-iur` to verify `WINDOWS_CI_PIPELINES_VERIFIED`.
- **Next Task**: `NỐT ANDROID PHONE — WINDOWS V1.2.0 BASELINE INHERITANCE & ARCHITECTURE AUDIT` (Honor X9e Pro, independent workspace).
