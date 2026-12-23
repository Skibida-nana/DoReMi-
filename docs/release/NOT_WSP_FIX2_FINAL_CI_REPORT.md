# NỐT v1.2.0 — WSP-FIX2 FINAL CI REPORT

## A. Root Cause
- **Failing Step**: Electron native dependency verification (`better-sqlite3 still failed to load in Electron after rebuild`).
- **Root Cause**: Inline PowerShell probe + `electron-rebuild` fallback lacked isolated `ELECTRON_RUN_AS_NODE=1` handling, diagnostic `stdout`/`stderr`/exit-code reporting, and deterministic `better-sqlite3` `:memory:` SQLite query verification.
- **Verified Runtime**: Electron `45.4.1`, Node `24.22.3`, Module ABI `150`, Arch `x64`, Platform `win32`.

## B. Corrective Changes
- Created `scripts/verify-electron-sqlite.mjs` and added `"verify:sqlite": "node scripts/verify-electron-sqlite.mjs"` in `package.json`.
  - Runs `electron.exe` with `ELECTRON_RUN_AS_NODE=1` in an isolated child process (never leaks to `smoke-electron.mjs` or `electron-builder`).
  - Verifies `better-sqlite3` resolution, `new Database(':memory:')`, and `SELECT 1 AS ok`.
  - On failure, prints full `exitCode`, `stdout`, `stderr`, runs `npm run rebuild:electron` once, and retries with full diagnostics.
- Updated `.github/workflows/release-windows.yml` to run `npm run verify:sqlite` right after `npm run ensure:electron` and before `npm run doctor`.

## C. Local Verification
- `npm run verify:sqlite`: **PASS** (`BETTER_SQLITE3_ELECTRON_OK`)
- `npm run lint`: **PASS** (`0` errors)
- `npm run codecs:verify`: **OK** (`manifest.json`)
- `npm run test:electron -- tests/phase710-brand-glass-rc5.test.ts tests/iur-update-system.test.ts tests/phase521-ui-guide-sync.test.ts tests/database.test.ts`: **26/26 PASS**

## D. Stable Preservation & Android Handoff
- Approved tag `v1.2.0` (`daf090173104ec2b513994eafcfd6d4a78d41f42`) and `release/v1.2.0/` artifacts remain **100% untouched**.
- Draft GitHub Release ID `488170531` remains **Draft** (`STABLE_DRAFT_READY`).
- **GitHub Actions CI**: `NOT_RUN` from local CLI (`gh` CLI not installed); trigger `Release Windows (Draft)` via `workflow_dispatch` on `feature/not-v1.2.0-unified-iur` to obtain `CI_PIPELINE_VERIFIED`.
- **Next Task**: `NỐT ANDROID PHONE — WINDOWS V1.2.0 BASELINE INHERITANCE & ARCHITECTURE AUDIT` (Honor X9e Pro, independent workspace).
