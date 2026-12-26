# NỐT 2.0 — M01-R11 Packaged Runtime Independence & Feature Gate Report

**Workstream:** `R11-E`  
**Windows Commit:** `db76bf4` | **Android Commit:** `637f740`

## 1. Windows Packaged Runtime Independence (`r11-packaged-runtime-check.mjs`)
Launched `qa/packaged/not-2.0-m01-reference/windows/win-unpacked/NOT.exe` with:
- `DOREMI_REAL_FFMPEG_DIR` **deleted**
- `FFMPEG_PATH` / `DOREMI_FFMPEG_PATH` **deleted**
- `PATH` stripped strictly to `C:\Windows\System32;C:\Windows`
- `NOT_CANDIDATE_FEATURE_FREEZE = '1'`
- Isolated temp `DOREMI_SMOKE_USER_DATA`

**Observed Result:** `status = 0` (`ok: true, isPackaged: true, hasApi: true, sqliteVersion: "3.54.1", alacDecoderVersion: "0.1.1"`). `THIRD_PARTY_NOTICES.md` (`true`) and `resources/licenses/@mgz-dev/alac/NOTICE` (`true`) verified present inside packaged output.

## 2. Transitive Dependency Blocker Audit (`M01-R11-PKG-001`)
- **Affected Artifact:** `qa/packaged/r11-temp-990af83/win-unpacked/NOT.exe` (temporary comparison build of `990af83`, **NOT** M01 Reference).
- **Root Cause:** Creating `G:\tmp-not-990af83\node_modules` via NTFS directory junction (`mklink /J`) caused `electron-builder` v26's npm dependency walker to fail resolving nested/transitive paths (`cannot find path for dependency dijkstrajs@undefined`), omitting `dijkstrajs` and `pngjs` from `app.asar` (`nm_count = 16`).
- **Verification of M01 Reference:** ASAR header inspection confirmed `qa/packaged/not-2.0-m01-reference/windows/win-unpacked/resources/app.asar` ALREADY contains the full `nm_count = 65` closure (`has_dijkstrajs: true, has_pngjs: true, has_qrcode: true`).
- **Resolution:** Removed junction, performed clean `npm install` + `npm run build` + `electron-builder --win --dir` in `G:\tmp-not-990af83` (`docs/not-2.0/logs/m01-r11/build-990af83.log`), restoring `nm_count = 65` (`has_dijkstrajs: true`), passing `smoke-electron.mjs` (`exit 0`) and CDP runtime Host+UI check (`hostState: "STANDBY", port: 48620, hasRootChildren: true`).

## 3. End-to-End Feature Gate Hardening
- **Android (`637f740`)**: Added `BuildConfig.CANDIDATE_FEATURE_FREEZE` in `android/app/build.gradle.kts`, enforced `FEATURE_GATED_IN_CANDIDATE` directly in `MainActivity.kt` bridge methods (`connectProvisionRemote`, `getGoogleDriveStatus`, `gdriveSetClientId`, `gdriveStartAuth`, `gdriveDisconnect`, `gdriveListFiles`), and updated `src/shared/contracts/feature-gates.ts` to also honor `VITE_NOT_CANDIDATE_FEATURE_FREEZE` and `globalThis.__NOT_CANDIDATE_FEATURE_FREEZE`.
- **Verification**: `tests/m01-feature-gates.test.ts` **PASS (3/3 Win, 3/3 And)**, `npx tsc --noEmit` **PASS**, `.\gradlew.bat testDebugUnitTest --no-daemon` **PASS**.
