# BIA-01.1 — Brand Asset Audit Report (`NỐT`)

**Date:** 2026-12-07  
**Baseline Branch / Commit:** `feature/nrc-windows-native-core` @ `081b8c9` (with uncommitted `NRC-15B-FIX1` `v1.1.0` Stable Candidate state preserved)  
**Official Brand Identity:** **NỐT** (`nốt.` wordmark, `n.` monogram, Editorial Signature Concept 03 — `#17191D` Obsidian, `#F4F4F2` Paper, `#A69B87` Warm Stone)

---

## 1. Existing Assets Inventory

| Category | Location | Status | Notes |
|---|---|---|---|
| Official SVG Masters | `build/brand/*.svg` (16 files) & `src/renderer/src/assets/brand/*.svg` (16 files) | Present & synced | `icon-primary-light.svg`, `icon-dark.svg`, `icon-mono-dark.svg`, `icon-mono-light.svg`, `icon-simplified-small.svg`, `symbol-transparent.svg`, `tray-icon.svg`, `wordmark-*.svg`, `lockup-*.svg`, `future-*.svg` |
| Raster PNGs | `build/brand/raster/*.png` | Partial | `icon-{16..1024}.png`, `icon-light-{16..1024}.png`, `tray-{16..48}.png`; missing `icon-dark-40.png` |
| Windows Multi-Res ICO | `build/icon.ico` | **Incomplete (9/10 sizes)** | Contains `16, 20, 24, 32, 40, 48, 64, 128, 256` (`96×96` missing) |
| Windows Tray ICO | `build/tray.ico`, `build/tray.png` | Present | 5 sizes (`16, 20, 24, 32, 48`) |
| React Brand Component | `src/renderer/src/assets/brand/NotBrandMark.tsx` | Present | Used in renderer UI |
| Legacy / Design Exports | `design-system/not-immersive-editorial/brand/exports/` | Archived design exports | Preserved; not referenced by runtime or build |
| Unified Cross-Platform Tree | `assets/branding/` | **Missing** | Needs centralized `master/`, `windows/`, `android/`, `ios/`, `web/`, `tray/`, `documentation/` |

---

## 2. Current Icon Mapping

| Surface | Source / Mechanism | Current State (`v1.1.0` Candidate) |
|---|---|---|
| Main `BrowserWindow` | `src/main/windows/main-window.ts` (`resolveWindowIconPath()`) + `SystemAppearanceService.syncRuntimeIcons()` | Uses `process.resourcesPath/icon.ico` / `brand/icon-256.png` when packaged; `build/icon.ico` in dev |
| Mini Player `BrowserWindow` | `src/main/windows/mini-player-window.ts` (`resolveWindowIconPath()`) | Uses `icon.ico` at creation (`skipTaskbar: true`) |
| System Tray | `src/main/index.ts` + `SystemAppearanceService` | Uses `tray/tray.ico` / `tray/tray.png` |
| Windows AppUserModelID | `src/main/index.ts:527` (`app.setAppUserModelId('com.losslessplayer.desktop')`) | Matches `electron-builder.yml` `appId: com.losslessplayer.desktop` |
| Renderer HTML Favicon | `src/renderer/index.html` | **Missing `<link rel="icon">`** |
| Packaged `NỐT.exe` (`v1.0.0`) | `release/v1.0.0/win-unpacked/NỐT.exe` | Has NỐT icon (`SHA-256` matches `build/icon.ico`: `4381486EE5...`) |
| Packaged `NỐT.exe` (`v1.1.0` Candidate) | `qa/packaged/nrc15b-fix1-stable-candidate/win-unpacked/NỐT.exe` | **DEFAULT ELECTRON ICON** (`SHA-256` matches `node_modules/electron/dist/electron.exe`: `74D479EEB7...`) |
| Installer (`NOT-1.1.0-x64-setup.exe`) | `electron-builder.yml` (`nsis.installerIcon: build/icon.ico`) | Has NỐT icon (`4381486EE5...`), but installs `NỐT.exe` with default Electron icon |

---

## 3. Root Cause Analysis

1. **Primary Root Cause — `win.signAndEditExecutable: false` in `scripts/nrc15b/stable-candidate-electron-builder.yml` (and `scripts/nrc*/electron-builder.yml`):**
   - `scripts/nrc15b/stable-candidate-electron-builder.yml` extends `electron-builder.yml` and sets `win.signAndEditExecutable: false`.
   - In `electron-builder`, `signAndEditExecutable: false` disables `rcedit` resource editing on the unpacked `NỐT.exe` binary.
   - Verified via `[System.Drawing.Icon]::ExtractAssociatedIcon`: `qa/packaged/nrc15b-fix1-stable-candidate/win-unpacked/NỐT.exe` produces `SHA-256: 74D479EEB7E2C326A37C286D85F4040944862962F9B10F18BDD6B520C98DB4F4`, which is **byte-for-byte identical** to `node_modules/electron/dist/electron.exe`.
   - Consequently, Windows File Explorer, Desktop Shortcuts, Start Menu Shortcuts, Windows Search, Installed Apps, and pinned Taskbar shortcuts all display the default Electron icon for `NỐT.exe`.
2. **Secondary Root Cause — Missing `96×96` resolution in `build/icon.ico`:**
   - `scripts/rasterize-brand-assets.cjs` only embeds `[16, 20, 24, 32, 40, 48, 64, 128, 256]` (9 entries), omitting `96×96` required for Windows 150%/200% DPI scaling clarity.
3. **Tertiary Gaps:**
   - `src/renderer/index.html` lacks a `<link rel="icon">` favicon.
   - `resolveWindowIconPath()` in `src/main/windows/main-window.ts` lacks a packaged PNG fallback (`brand/icon-256.png`) if `icon.ico` is unavailable.
   - `assets/branding/` unified cross-platform structure (Android Phone/Car/TV/Tablet, iOS 1024×1024 unrounded master, Web PWA) is not yet generated.
   - Windows Shell Icon Cache on machines that previously installed `v1.1.0` candidate may retain the cached Electron icon even after upgrading until Explorer icon cache / shortcut is refreshed.

---

## 4. Missing Assets

- `build/icon.ico`: `96×96` PNG entry (10th resolution).
- `build/brand/raster/icon-dark-40.png`.
- `assets/branding/` unified cross-platform tree (`master/`, `windows/`, `tray/`, `web/`, `android/`, `ios/`, `documentation/`).
- `src/renderer/public/favicon.svg` / `favicon.ico` (or `public/favicon.svg`).

---

## 5. Packaging Issues

- `scripts/nrc15b/stable-candidate-electron-builder.yml` has `win.signAndEditExecutable: false`, preventing `rcedit` from embedding `build/icon.ico` and PE version/product metadata into `NỐT.exe`.
- Removing `signAndEditExecutable: false` from `stable-candidate-electron-builder.yml` (while keeping `appId: com.losslessplayer.desktop`, `productName: NỐT`, `shortcutName: NỐT`, `deleteAppDataOnUninstall: false`) will restore `rcedit` icon embedding without requiring a code-signing certificate.

---

## 6. Proposed Fixes

1. Update `scripts/rasterize-brand-assets.cjs` to include `96×96` in `ICO_SIZES` (10 resolutions total) and generate `icon-dark-40.png` + unified `assets/branding/` cross-platform assets.
2. Harden `src/main/windows/main-window.ts` (`resolveWindowIconPath()`) with packaged PNG fallback and add `<link rel="icon">` to `src/renderer/index.html`.
3. Remove `signAndEditExecutable: false` from `scripts/nrc15b/stable-candidate-electron-builder.yml` (and verify `electron-builder` embeds `build/icon.ico` into `NỐT.exe`).
4. Verify `NỐT.exe`, `NOT-1.1.0-x64-setup.exe`, and `NOT-1.1.0-x64-portable.exe` extracted icon SHA-256 no longer matches `electron.exe` and matches `build/icon.ico`.
5. Document Windows Icon Cache refresh instructions for Product Owner UAT without modifying or restarting the user's Explorer session.

---

## 7. Regression Risks

- **Low:** `tests/phase710-brand-glass-rc5.test.ts:106` currently asserts `iconIco.readUInt16LE(4) === 9`. Updating `build/icon.ico` to 10 resolutions requires updating that assertion to `10`.
- **Low:** `electron-builder` without `signAndEditExecutable: false` will run `rcedit` on `NỐT.exe`; must verify `winCodeSign` / `rcedit` works in the local environment without needing network download or a signing cert.
- **Zero risk to Protected Areas:** Playback, Rust Native Core, SQLite schema/userData, `appId`, Focus Vinyl, Editorial Gallery, and Mini Player layout/behavior remain untouched.
