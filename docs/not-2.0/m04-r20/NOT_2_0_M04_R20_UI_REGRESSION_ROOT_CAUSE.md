# NỐT 2.0 — M04-R20 UI Regression Root Cause Analysis

**Date:** 2026-12-27 | **Branch:** `fix/not-2.0-m04-r20-stable-ui-parity` | **Baseline:** Windows Stable v1.2.0 (`daf0901`) vs M04 (`bd8459a`)

## 1. Executive Summary
`git diff daf0901..HEAD -- src/renderer` returned empty output: the original Windows Stable v1.2.0 renderer in `src/renderer/src/` (146 files) remained 100% intact. However, `tauri-m03` and `tauri-m04` bypassed `src/renderer/src/app/App.tsx` and mounted a synthetic QA shell (`tauri-m04/src/App.tsx`, `M04EditorialGallery.tsx`, `M04LibraryView.tsx`, `tauri-player-store-shim.ts`), causing severe visual, functional, and UX divergence from Stable v1.2.0.

---

## 2. Detailed Root Cause Ledger

### RC-01: Synthetic QA App Shell Replaced Stable `App.tsx` & Design System
- **Baseline Implementation:** `src/renderer/src/app/App.tsx` renders `OverlayHostProvider`, `Sidebar` (76px theme-aware glass rail + auto-hide in Now Playing), `TopHeader` (`nốt.` wordmark + Back/Forward history), `HomePage`, `PlaylistsPage` (`EditorialPlaylistGallery`), `LibraryPage`, `NowPlayingPage`, `AudioLabPage`, `SettingsPage`, `MiniPlayer`, `QueueDrawer`, and multi-layer Liquid Glass / ambient / custom background / adaptive artwork accent system.
- **Current Implementation (`bd8459a`):** `tauri-m04/src/main.tsx` mounted `tauri-m04/src/App.tsx` with a horizontal pill `<header>` (`M04 LIBRARY`, `Trang chủ`, `Thư viện`, `Đang phát`, `Audio Lab & QA`) and `vite.config.ts` aliased `player-store` to `tauri-player-store-shim.ts`.
- **Difference & UX Impact:** Lost Liquid Glass hierarchy, Sidebar navigation, Settings/Theme/Background personalization, Album/Artist/Playlist detail pages, and authentic `HomePage` discovery.
- **Solution:** Remove `tauri-player-store-shim.ts` alias and mount `src/renderer/src/app/App.tsx` directly in `tauri-m04/src/main.tsx` backed by a complete `LosslessDesktopApi` adapter (`tauri-lossless-api.ts`).
- **Evidence:** `src/renderer/src/app/App.tsx`, `tauri-m04/src/App.tsx:445-596`, `tauri-m04/vite.config.ts:10-13`.

### RC-02: Duplicate Favorites Cards & Placeholder Artwork in Editorial Gallery
- **Baseline Implementation:** `src/renderer/src/components/EditorialPlaylistGallery.tsx` renders real playlists with `PlaylistPortraitArtwork` (4-track collage or custom cover) and authentic empty-state handling.
- **Current Implementation:** `tauri-m04/src/components/M04EditorialGallery.tsx:49-85` pushed `Bài hát Yêu thích` and `Toàn bộ Thư viện` (`SQLITE V15`), then looped `while (items.length > 0 && items.length < 7)` indexing `items[items.length % playlists.length]`. When launched without `--migrate-m00` (`playlists = []`), `items.length % 0` evaluated to `NaN`, falling back to `items[0]` (`Bài hát Yêu thích`) 6 times with hardcoded `DEFAULT_DOREMI_ARTWORK_URL`.
- **UX Impact:** Repeated identical `FAVORITES` cards with purple vinyl placeholder and technical `SQLITE V15` badge on Home.
- **Solution:** Restore real `HomePage` + `PlaylistsPage` (`EditorialPlaylistGallery`) from `src/renderer/src/`.
- **Evidence:** `tauri-m04/src/components/M04EditorialGallery.tsx:78-84`, `diag-m04-raw.png`.

### RC-03: Standard Now Playing Rendered Vinyl + Tonearm + Permanent `RUST QUEUE AUTHORITY`
- **Baseline Implementation:** `src/renderer/src/pages/NowPlayingPage.tsx:1435` hides `vinyl-shared-transform-stage` (`opacity: isStandardMode ? 0 : 1`) so Standard renders `CrossfadeArtwork` + editorial track info + lyrics/queue tabs.
- **Current Implementation:** `tauri-m04/src/App.tsx:680-715` mounted `<VinylTurntable />` unconditionally at full opacity across `standard`, `focus`, and `orbital`, and rendered a permanent left `RUST QUEUE AUTHORITY` panel.
- **UX Impact:** Standard Now Playing looked identical to a turntable prototype instead of Stable v1.2.0.
- **Solution:** Restore real `NowPlayingPage.tsx` with `CrossfadeArtwork` in Standard and preserved Focus Vinyl / Orbital geometries.
- **Evidence:** `src/renderer/src/pages/NowPlayingPage.tsx:1435,2021`, `tauri-m04/src/App.tsx:680-730`.

### RC-04: Top-Left White Rectangle Artifact & Window Flash
- **Baseline Implementation:** Electron `mini-player-window.ts` creates `mini-player` with `transparent: true`, `frame: false`, positioned at bottom-right work area; `main-window.ts` sets `backgroundColor: '#09090b'`.
- **Current Implementation:** `tauri-m04/src-tauri/src/m03.rs:474-485` created `mini-player` **without** `.transparent(true)` and **without** screen position (defaulting to `(0, 0)` top-left with opaque white WebView2 backing), while `tauri.conf.json` omitted `backgroundColor` on `main`.
- **UX Impact:** Large opaque white rectangle / white flash visible in top-left on cold start, resize, and MiniPlayer open.
- **Solution:** Set `"backgroundColor": "#080A0F"` on `main`, add `shell_set_window_theme`, and configure `mini-player` with `.transparent(true)`, `.shadow(false)`, and bottom-right work-area positioning.
- **Evidence:** `tauri-m04/src-tauri/src/m03.rs:474-485`, `tauri-m04/src-tauri/tauri.conf.json:12-23`.

### RC-05: QA / Diagnostic Labels Exposed in User-Facing UI
- **Current Implementation:** `M04 LIBRARY` badge, `Audio Lab & QA` top nav tab, `Runtime Isolation & Domain Boundaries` (`IMPLEMENTED_M03`, `DEFERRED_M05`, `FEATURE_FROZEN`), `Verify PCM SHA-256` exposed directly in the main navigation.
- **Solution:** Restore Stable navigation (`Audio Lab` for audiophile EQ/DSP only) and isolate developer/QA diagnostics strictly behind `?qa=1` / `Ctrl+Shift+D`.
