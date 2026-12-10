# BIA-01 — Release Readiness (`NỐT` Windows `v1.1.0` Candidate)

**Status:** `BIA_01_FIX3_READY_FOR_PHYSICAL_UAT`  
**Target Build:** `qa/packaged/bia01-fix3-permanent-taskbar-uat/win-unpacked/NOT.exe` (`v1.1.0` unpacked UAT; installer packaging deferred until Physical UAT PASS)

## Release Gate Checklist
- [x] Root cause of default Electron icon in EXE fixed (`signAndEditExecutable: false` removed).
- [x] Root cause of Windows Taskbar Electron icon isolated & fixed (`BIA-01-FIX2/FIX3`: `NOT.exe` + `com.notmusic.desktop` + `setAppDetails()`).
- [x] `build/icon.ico` upgraded to all 10 required Windows resolutions (`16..256` @ 32bpp).
- [x] Unified cross-platform `assets/branding/` generated (`master/`, `windows/`, `tray/`, `web/`, `android/`, `ios/`, `documentation/`).
- [x] `NOT.exe` embedded icon (`4381486EE5...`), `WScript.Shell` shortcut creation, `AppUserModelID = com.notmusic.desktop`, and `userData = Lossless Player` verified.
- [ ] Product Owner Physical UAT on `bia01-fix3-permanent-taskbar-uat/win-unpacked/NOT.exe` — `PHYSICAL_UAT_REQUIRED`.
- [ ] Full Node test suite & Full Electron test suite — `NOT_RUN` (deferred to Stage 3 Release Gate after Physical UAT PASS).
