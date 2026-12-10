# BIA-01 — Implementation Report (`NỐT`)

**Date:** 2026-12-07  
**Branch:** `feature/nrc-windows-native-core` (`081b8c9` + `NRC-15B-FIX1` + `BIA-01` + `BIA-01-FIX3`)  
**Verdict:** `BIA_01_FIX3_READY_FOR_PHYSICAL_UAT`

## Summary of Changes
1. **Root Cause Fixed:** Removed `win.signAndEditExecutable: false` from `scripts/nrc15b/stable-candidate-electron-builder.yml` so `electron-builder` executes `rcedit` to embed `build/icon.ico` into the executable.
2. **Taskbar Shell Identity & ASCII Executable (`BIA-01-FIX2/FIX3`):** Based on Product Owner UAT (`E=PASS`, `F=FAIL`, `G=BLOCKED`), set `win.executableName: NOT` (`NOT.exe`) in `electron-builder.yml` and `scripts/nrc15b/stable-candidate-electron-builder.yml` (preserving `productName: NỐT`, `shortcutName: NỐT`, `appId: com.losslessplayer.desktop`, `userData: Lossless Player`), and standardized runtime `AppUserModelID` to `com.notmusic.desktop` in `src/main/index.ts` and `src/main/windows/main-window.ts` (`setAppDetails`), removing all `NOT_DIAG_*` overrides.
2. **10-Resolution Windows ICO:** Updated `scripts/rasterize-brand-assets.cjs` to include `96×96` (`[16, 20, 24, 32, 40, 48, 64, 96, 128, 256]`) and generate `icon-dark-40.png`.
3. **Unified Brand Asset System & Cross-Platform Prep:** Created `scripts/generate-cross-platform-brand-assets.cjs` generating `assets/branding/{master,windows,tray,web,android,ios,documentation}/` from official `build/brand/*.svg` masters, plus `src/renderer/public/favicon.{svg,ico}`.
4. **Runtime Icon Integration:** Updated `src/main/windows/main-window.ts` (`resolveWindowIconPath()`) with packaged PNG fallback (`brand/icon-256.png`) and added `<link rel="icon">` to `src/renderer/index.html`.
5. **Packaged `v1.1.0` Candidate:** Rebuilt `qa/packaged/nrc15b-fix1-stable-candidate/` (`NOT-1.1.0-x64-setup.exe`, `NOT-1.1.0-x64-portable.exe`, `NOT-1.1.0-x64-portable.zip`, `win-unpacked/NỐT.exe`) and updated `SHA256SUMS.txt`.

## Modified & Added Files
- `scripts/rasterize-brand-assets.cjs`
- `scripts/generate-cross-platform-brand-assets.cjs` (new)
- `scripts/nrc15b/stable-candidate-electron-builder.yml`
- `src/main/windows/main-window.ts`
- `src/renderer/index.html`
- `src/renderer/public/favicon.svg`, `src/renderer/public/favicon.ico` (new)
- `build/icon.ico`, `build/brand/raster/icon-dark-40.png`
- `assets/branding/**` (new unified cross-platform tree)
- `tests/phase710-brand-glass-rc5.test.ts`
- `tests/bia01-brand-icon-standardization.test.ts` (new)
- `docs/brand/BIA_01_*.md` (new)
