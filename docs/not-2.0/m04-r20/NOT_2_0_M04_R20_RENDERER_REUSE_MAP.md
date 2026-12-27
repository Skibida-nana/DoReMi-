# NỐT 2.0 — M04-R20 Renderer Reuse Map

**Architecture:** `src/renderer/src/` (Windows Stable v1.2.0 `daf0901`) -> `tauri-m04/src/api/tauri-lossless-api.ts` -> Rust Native Backend (`not-storage` + `not-windows-audio` + `tauri-m04`).

## 1. Reused Unmodified Stable v1.2.0 Modules
- **App Shell & Chrome:** `app/App.tsx`, `components/Sidebar.tsx`, `components/TopHeader.tsx`, `components/OverlayLayer.tsx`, `components/AppErrorBoundary.tsx`.
- **Home & Collections:** `pages/HomePage.tsx`, `pages/PlaylistsPage.tsx`, `components/EditorialPlaylistGallery.tsx`, `components/HomeEditorialTypography.tsx`, `pages/LibraryPage.tsx`, `pages/AlbumDetailPage.tsx`, `pages/ArtistDetailPage.tsx`, `pages/PlaylistDetailPage.tsx`, `pages/SearchPage.tsx`, `pages/StatisticsPage.tsx`.
- **Now Playing & MiniPlayer:** `pages/NowPlayingPage.tsx` (`Standard`, `Focus Vinyl`, `Orbital`), `components/VinylTurntable.tsx`, `components/NveSpectrumCanvas.tsx`, `components/FocusMinimalLyrics.tsx`, `components/OrbitalMinimalLyrics.tsx`, `components/CrossfadeArtwork.tsx`, `components/MiniPlayer.tsx`, `components/DesktopMiniPlayerApp.tsx`, `components/HybridWaveformSeekBar.tsx`, `components/QueueDrawer.tsx`, `components/QuickEqPopover.tsx`.
- **Audio Lab & Settings:** `pages/AudioLabPage.tsx`, `pages/SettingsPage.tsx`, `pages/ProfilePage.tsx`, `stores/{ui-store,library-store,player-store}.ts`, `styles/{index,motion-tokens}.css`.

## 2. Minimal Tauri-Gated Hooks Added
- `src/shared/contracts/media-protocol.ts`: `buildMediaSchemeBase()` maps `lossless-media://` to `http://lossless-media.localhost/` inside WebView2 (`__TAURI_INTERNALS__`) while leaving Electron/Node behavior untouched.
- `src/renderer/src/utils/waveform-seek.ts`: Optional `window.losslessApi.getTrackWaveformPeaks()` hook routes static waveform peak computation to Rust `audio_get_waveform_cancellable`.
- `tauri-m04/src/api/tauri-lossless-api.ts`: Full typed `LosslessDesktopApi` adapter backed by `not-storage` and `not-windows-audio`.

## 3. Removed Synthetic QA Shell Files
- Deleted from `tauri-m04/src/`: `App.tsx`, `M03EditorialGallery.tsx`, `M04EditorialGallery.tsx`, `M04LibraryView.tsx`, `M03QuickEqPopover.tsx`, `tauri-player-store-shim.ts`, `m03-qa-catalog.ts`.
