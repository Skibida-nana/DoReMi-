# NỐT v1.2.0 — WSP-FIX1 VERSION & CI FINAL REPORT

## 1. Root Cause
- Git tag `v1.2.0` (pointing to approved baseline `daf090173104ec2b513994eafcfd6d4a78d41f42`) triggered `.github/workflows/release-windows.yml` (Run `50338268131`).
- `Validate SemVer, tag & channel policy` failed because `package.json` still held `1.0.0` and `package-lock.json` held `1.0.0-rc.9`, while `tests/phase710-brand-glass-rc5.test.ts:113` hardcoded `assert.equal(pkg.version, '1.0.0')`.
- Additionally, `.github/workflows/release-windows.yml` was missing `$version = "${{ steps.meta.outputs.version }}"` in the packaging step and did not gate `Create Draft GitHub Release` to tag-triggered runs only.

## 2. Version Metadata Synchronization
- **Old**: `package.json` = `1.0.0`, `package-lock.json` = `1.0.0-rc.9`, `docs/USER_GUIDE.md` = `v1.0.0`
- **Corrected**: `package.json` = `1.2.0`, `package-lock.json` (`version` & `packages[""].version`) = `1.2.0`, `docs/USER_GUIDE.md` = `v1.2.0`
- **Single Source of Truth**: `package.json` (`version`), validated against `package-lock.json` via `scripts/iur/sync-version.mjs --check`.

## 3. Files Changed
- `package.json`
- `package-lock.json`
- `docs/USER_GUIDE.md`
- `tests/phase710-brand-glass-rc5.test.ts`
- `scripts/iur/sync-version.mjs`
- `.github/workflows/release-windows.yml`
- `docs/release/NOT_FUTURE_RELEASE_CONTRACT.md`
- `docs/release/NOT_WSP_FIX1_VERSION_CI_FINAL_REPORT.md`

## 4. Approved Tag & Artifact Protection
- Tag `v1.2.0` (`6edbc57548b95f485f7d4d8109e29db8e19b756f` -> `daf090173104ec2b513994eafcfd6d4a78d41f42`) was **NOT** moved, deleted, or rewritten.
- Approved artifacts in `G:\Source code DoReMi\release\v1.2.0\` were verified untouched:
  - `NOT-1.2.0-x64-setup.exe` (`135,937,305` bytes, SHA-256 `a5815cc8671e7c4c92a713240de5ae54b78142c175e5069588239844a2492b10`)
  - `NOT-1.2.0-x64-portable.exe` (`123,255,376` bytes, SHA-256 `18fdfd5a88b47291b9e9cb8eb4cfc1bac776da8a55e8009079ba60638af6cf1a`)
  - `NOT-1.2.0-x64-portable.zip` (`171,581,285` bytes, SHA-256 `edf028e6627c6947def443db43fa083a1e1679dca9bd4915af49b9f7eaaec5e3`)
  - `latest.yml` (`version: 1.2.0`, `sha512: k3/SmFo1tSCTDxWPdRxzjl5/9X/pkfCMPCLi5yn6ZJSRfyliak5I5ApVNj4/gY66+Cj+OlTPS7BpzfCh3xqA3Q==`)

## 5. Security & Release Status
- **Authenticode**: `UNSIGNED_INSTALLER` (personal app, no commercial Authenticode certificate).
- **Artifact Integrity**: `ARTIFACT_INTEGRITY_VERIFIED` (SHA-256 + SHA-512 in `latest.yml`).
- **Draft Release**: ID `488170531` remains **Draft** (`STABLE_DRAFT_READY`, `SOURCE_SYNCED_TO_GITHUB`, `PRODUCT_OWNER_FINAL_UAT_PASS`).
- **Next**: `NỐT ANDROID PHONE — WINDOWS V1.2.0 BASELINE INHERITANCE & ARCHITECTURE AUDIT` (Honor X9e Pro, independent workspace).
