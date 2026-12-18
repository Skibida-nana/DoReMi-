# UNIFIED_MULTI_WINDOW_THEME_REPORT.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Desktop Mini Player Waveform Seek Bar
- Replaced the legacy `<input type="range">` in `src/renderer/src/components/DesktopMiniPlayerApp.tsx` with the shared `HybridWaveformSeekBar` component.
- Extended `HybridWaveformSeekBar` (`src/renderer/src/components/HybridWaveformSeekBar.tsx`) with `precomputedBars?: number[] | null`, `externalCurrentTimeSec?: number`, and `className?: string` so secondary Electron windows can render identical waveform seek bars without duplicating audio decoding or file reads.
- Extended `MiniPlayerSnapshot` (`src/shared/types/mini-player.ts`) with `waveformBars?: number[] | null` populated by `mini-player-bridge.ts` (`72` bars from `sharedWaveformCache`, plus immediate re-publish when waveform generation finishes).

## 2. Cross-Window Theme & Accent Synchronization
- Fixed `src/renderer/src/player/mini-player-bridge.ts` to read `uiStore.getUserAccentPalette()` instead of `getPaletteForTrack(track.id)` so `accentHex`, `secondaryHex`, and `glowRgb` always match the user's effective Main Window accent (`Đỏ`/`Cam`/`Xanh`/Đồng bộ/Tùy chỉnh).
- Added immediate snapshot publish on `accentHex` or `theme` transitions in `mini-player-bridge.ts`.
- Synced `--user-accent` and `--user-accent-rgb` CSS custom properties onto `document.documentElement.style` in `DesktopMiniPlayerApp.tsx`.

## 3. Orbital Lyrics Contrast & Soundwave Attenuation
- Updated active lyric color in `src/renderer/src/components/OrbitalMinimalLyrics.tsx` from `accentColor` to `var(--text-primary)` with contrast `textShadow` so active lyrics remain crisp over any accent/soundwave hue.
- Added localized right-side CSS `maskImage` attenuation on `orbital-horizontal-soundwave` in `src/renderer/src/pages/NowPlayingPage.tsx` whenever `isOrbitalLyricsOpen && viewport.width >= 960`.
