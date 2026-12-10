# BIA-01 — Icon Mapping (`NỐT`)

## Windows Desktop & Shell Icon Mapping

| Surface | Source Asset | Resolution / Format | Runtime / Build Mechanism |
|---|---|---|---|
| `NỐT.exe` Executable Icon | `build/icon.ico` | 10-res ICO (`16, 20, 24, 32, 40, 48, 64, 96, 128, 256` @ 32bpp) | `electron-builder` (`win.icon: build/icon.ico`, `rcedit` enabled) |
| Main `BrowserWindow` (Default) | `resources/brand/icon-256.png` / `resources/icon.ico` (packaged), `build/icon.ico` (dev) | 256×256 PNG / 10-res ICO | `resolveWindowIconPath()` in `src/main/windows/main-window.ts` + `SystemAppearanceService.syncRuntimeIcons()` |
| Main `BrowserWindow` (Accent/System) | `resources/brand/icon-64.png` / `icon-light-64.png` | 64×64 PNG (dynamic dot tint) | `SystemAppearanceService.syncRuntimeIcons()` |
| Mini Player `BrowserWindow` | `resolveWindowIconPath()` (`build/icon.ico` / `resources/icon.ico`) | 10-res ICO | `MiniPlayerWindowManager.ensureWindow()` (`skipTaskbar: true`) |
| System Tray | `resources/tray/tray.ico`, `resources/tray/tray.png` (packaged), `build/tray.ico`, `build/tray.png` (dev) | 5-res ICO (`16, 20, 24, 32, 48`) / 32×32 PNG | `src/main/index.ts` + `SystemAppearanceService` |
| NSIS Installer (`NOT-1.1.0-x64-setup.exe`) | `build/icon.ico` | 10-res ICO | `electron-builder.yml` `nsis.installerIcon` & `nsis.installerHeaderIcon` |
| NSIS Uninstaller | `build/icon.ico` | 10-res ICO | `electron-builder.yml` `nsis.uninstallerIcon` |
| Desktop & Start Menu Shortcuts | Embedded `NỐT.exe` icon + `AppUserModelID: com.losslessplayer.desktop` | 10-res ICO | `electron-builder.yml` (`createDesktopShortcut: true`, `createStartMenuShortcut: true`, `shortcutName: NỐT`) |
| Renderer HTML / Web Favicon | `src/renderer/public/favicon.svg`, `favicon.ico` | SVG + 3-res ICO (`16, 32, 48`) | `src/renderer/index.html` `<link rel="icon">` |
