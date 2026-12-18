# NER_CURRENT_STATE.md — NỐT v1.2.0 UNIFIED-UAT-R18 (NER-FIX1)

- **Execution Mode**: Antigravity Only
- **Workspace**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED`
- **Branch**: `feature/not-v1.2.0-unified` (base HEAD `c25de130ddc0a3a08bf4bbbb6ae33b1da3833ad8`)
- **Checkpoints**: `backups/r15-checkpoint.patch`, `backups/r16-checkpoint.patch`, `backups/r17-checkpoint.patch`
- **Protected Baselines**: Windows Stable v1.0.0/v1.1.0 preserved; `uat-r15` (12/12 PASS), `uat-r16`, `uat-r17` preserved.
- **Candidate**: `release/not-v1.2.0-unified-uat-r18/win-unpacked/NOT-UNIFIED-UAT.exe`
- **Status**: `READY FOR PRODUCT OWNER PHYSICAL UAT-R18`

## Completed in NER-FIX1 (UAT-R18)
1. **Floating Player Continuous Animation Fix (`REG-01`)**: Removed `sample.available` gate from `shouldAnimate` in `HybridWaveformSeekBar.tsx` so `requestAnimationFrame` remains active throughout playback instead of dying on frame 1 before `AudioContext.resume()` / `queryVisualization()` completes.
2. **Desktop Mini Player Live Audio Reactivity Fix (`REG-02`)**: Fixed `telemetryScratch` buffer size (`new Uint8Array(2048)` with dynamic resize `>= rawBinCount` instead of `64`/`256 < 512`) in `mini-player-bridge.ts`; added 16-band real FFT `liveBands` (`80ms` cadence) forwarded via `register-ipc.ts`; disabled `backgroundThrottling` on `mainWindow` while Mini Player is visible in `mini-player-window.ts`.
3. **Playback Bar Composition (`REG-03`)**: Consolidated `Title · Artist` + `Time` on Row 1 and gave `HybridWaveformSeekBar` full center width on Row 2 in `MiniPlayer.tsx`.
4. **Shared Control Material System & SegmentedControl (`UI-01`)**: Added `--control-*` tokens, `.not-control-secondary`, `.not-segmented-track`, `.not-segmented-item` in `index.css` and `SegmentedControl.tsx`; unified `SettingsPage.tsx` (`Mở thử NỐT Mini`, Theme Mode, Transition `0.5s–3s`), `AudioLabPage.tsx` (Graphic/Parametric, Slot A/B, Chép A→B, Bypass, Spectrum, Reset Flat), `QuickEqPopover.tsx`, and removed duplicate `sourcePicker` in `LibraryPage.tsx`.
