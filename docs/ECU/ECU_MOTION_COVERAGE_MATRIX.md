# ECU Motion Coverage Matrix (ECU-03 through ECU-07)

| Surface / System | Implementation | Tokens / Classes Used | Mode Adaptation (`Full / Balanced / Lite / Reduced`) |
|---|---|---|---|
| Motion Tokens & CSS | `src/shared/contracts/motion-tokens.ts`, `src/renderer/src/styles/motion-tokens.css` | `--not-dur-*`, `--not-ease-*` | Root `data-motion-mode` scales/disables durations & keyframes |
| Micro-interactions | `index.css`, `ToggleSwitch.tsx`, `MiniPlayer.tsx`, `HomePage.tsx` | `.not-btn-press`, `.not-icon-btn`, `.not-card-interactive`, `.not-row-interactive` | Press scale disabled in `reduced` |
| Page Transitions | `App.tsx` (`app-page-transition`) | `.not-page-enter` (`--not-dur-page`, `--not-ease-enter`) | Fade-only in `lite`; `animation: none` in `reduced`; non-blocking & interruptible |
| Sidebar | `Sidebar.tsx` | `.not-icon-btn`, `.not-interactive`, `policy.sidebarTransitionMs` | `220ms / 160ms / 120ms / 0ms` |
| Dropdowns & Context Menus | `OverlayLayer.tsx` (`AnchoredPopover`), `CustomSelect.tsx` | `.not-overlay-enter` (`--not-dur-overlay`) | Fade-only in `lite`; instant in `reduced` |
| Modals & Dialogs | `PlaylistPickerModal.tsx`, `TrackMetadataModal.tsx`, `LibrarySourcesAndMissingModal.tsx`, `AudioSpectrumAnalyzerModal.tsx` | `.not-modal-backdrop-enter`, `.not-modal-enter` (`--not-dur-modal`) | Fade-only in `lite`; instant in `reduced` |
| Queue Drawer | `QueueDrawer.tsx` | `.not-drawer-enter`, `.not-drawer-exit`, `pointer-events-none` on close | Instant close in `reduced`; interruptible |
| Toast & Search | `App.tsx` (`app-toast`), `SearchPage.tsx` | `.not-toast-enter`, `.not-search-results-enter` | Fade-only in `lite`; instant in `reduced` |
| Theme & Background | `App.tsx` (`Image()` preload + `ambientBackground`) | `.not-bg-crossfade` (`--not-dur-ambient`) | Preloads before swap; skips startup; `0ms` in `reduced` |
| Track Artwork | `use-preloaded-artwork.ts`, `CrossfadeArtwork.tsx`, `MiniPlayer.tsx`, `NowPlayingPage.tsx` | `.not-artwork-enter` (`--not-dur-ambient`) | Latest-wins; `480ms` Full/Balanced, `180ms` Lite, `0ms` Reduced |
| Track Info & Mini Player | `MiniPlayer.tsx`, `NowPlayingPage.tsx` | `.not-track-info-enter`, `.not-mini-player-enter` | Fade-only in `lite`; instant in `reduced` |
| Lyrics | `NowPlayingLyricsPanel.tsx` | `--not-dur-overlay`, `--not-ease-standard` | Instant in `reduced`; `FocusMinimalLyrics.tsx` arc protected |
| Focus Vinyl | `VinylTurntable.tsx`, `FocusMinimalLyrics.tsx` | `ADR-057` protected (`1.8s` spin, resting geometry untouched) | `policy.vinylSpinAllowed` + `data-app-hidden="true"` suspension |
| Adaptive Motion Policy | `animation-policy.ts`, `ProfilePage.tsx` | `stepAutoMotionHysteresis`, `adaptationReason`, `motion-mode-effective-badge` | 5-second upgrade cooldown, immediate downgrade on ADPO critical |
