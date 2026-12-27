# NỐT 2.0 — M04-R20 Liquid Glass & Design System Restoration

## 1. Restored Token & Layer Architecture
By mounting `src/renderer/src/app/App.tsx` with `src/renderer/src/styles/index.css` directly in `tauri-m04`:
- **Atmospheric Backdrop (`lp-ambient-layer`):** Dynamic radial gradients derived from `--accent-glow-rgb` & `--accent-secondary-rgb` + optional custom wallpaper blur (`--glass-opacity`, `backgroundBlurPx`, `backgroundOverlayOpacity`).
- **Glass Surfaces:** `.lp-glass-panel`, `.lp-glass-subtle`, `.lp-glass-pill`, `--surface-glass`, `--surface-glass-strong`, `--surface-floating-player`, `--surface-popover` using `backdrop-filter` & `-webkit-backdrop-filter`.
- **Personalization Persistence:** `preferences_get` / `preferences_update` persist Dark/Light/System theme, accent preset, custom background (`lossless-media://profile/background`), surface opacity, blur, and overlay opacity in isolated `config_dir/preferences.json`.
- **Window Backing Sync:** `shell_set_window_theme` updates WebView2 `backgroundColor` (`#080A0F` dark / `#F6F7FB` light) and `mini-player` uses `.transparent(true).shadow(false)`.
