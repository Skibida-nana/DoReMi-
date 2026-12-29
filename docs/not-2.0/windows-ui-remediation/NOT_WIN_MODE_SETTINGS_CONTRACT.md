# NỐT 2.0 — Independent Playback Mode Settings Contract (`WIN-UI-05`)

## 1. Architecture (`src/shared/types/stage5.ts` & `presentation-lifecycle.ts`)
`NveListeningPreferences` separates display state into three independent persisted mode objects while keeping global playback settings (`shuffle`, `repeat`, `autoNext`, `EQ`, `volume`, `queue`) shared:
- **`StandardModeDisplayPreferences` (`standard`):** `lyricsVisible`, `artworkVisible`, `spectrumVisible`, `spectrumStyle`, `waveformVisible`, `backgroundEffects`, `controlsVisible`.
- **`FocusModeDisplayPreferences` (`focus`):** `vinylRotation`, `spectrumVisible`, `spectrumStyle`, `tonearmVisible`, `radialLyricsVisible`, `artworkVisible`, `waveformVisible`, `backgroundEffects`, `controlsVisible`.
- **`OrbitalModeDisplayPreferences` (`orbital`):** `discRotation`, `circularWaveformVisible`, `horizontalVisualizerVisible`, `spectrumStyle`, `lyricsVisible`, `tonearmVisible`, `waveformVisible`, `backgroundEffects`, `controlsVisible`.

## 2. Migration & Isolation Rules
- `normalizeNvePreferences(raw)` safely migrates legacy flat `spectrumVisible` / `controlsVisible` / `lyricsVisible` booleans when mode-specific objects are absent, preserving existing user preferences.
- `updateModeNvePreferences(current, mode, patch)` clones and updates only the target mode's bucket (`standard` | `focus` | `orbital`), guaranteeing zero cross-mode leakage.
- `NowPlayingPage.tsx` binds each mode's `AnchoredPopover` menu (`TÙY CHỌN NOW PLAYING`, `TÙY CHỌN FOCUS VINYL`, `TÙY CHỌN ORBITAL`) and Orbital lyrics toggle exclusively to its own bucket.
- `Escape` in Focus/Orbital closes active dialogs/menus -> closes revealed sidebar -> restores hidden `controlsVisible: true` -> only exits to `standard` when controls are already visible.
- **Note:** `tonearmVisible` is normalized and stored in `focus` and `orbital` buckets; runtime toggle wiring to `VinylTurntable` remains deferred (`NOT_WIRED` in UI popover, low priority).
