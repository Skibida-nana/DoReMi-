# NỐT 2.0 — Playback Design Decisions

1. **Two-Tier Mirrored Static Waveform (`WIN-UI-02`):**
   - Adopted SoundCloud-inspired dual-tier canvas (`horizonY = 0.64 * h`, lower reflection `0.52` height ratio at `0.42`/`0.34` alpha) using NỐT's active accent color for played bars and theme-aware neutral ink for unplayed/hover-preview bars.
   - Adaptive bar density: `computeAdaptiveWaveformBarCount(widthPx, { compact, dpr })` yields `160–440` bars in hero mode (`30px` canvas) and `72–180` in compact MiniPlayer (`18px` canvas).
2. **Strict Separation of Static vs. Realtime Pipelines:**
   - Static seekbar reads whole-track RMS+peak envelopes (`compute_waveform_peaks_cancellable`, 360 bins, FNV-1a disk-cached in `data_dir/cache/waveforms/`).
   - Realtime visualizer reads 1024-pt Hann-windowed FFT (`WINDOW = 1024`, `30 Hz` publish rate) via direct band-index Catmull-Rom interpolation + `tanh` soft-knee curve.
3. **Vinyl Artwork Parity (`WIN-UI-04`):**
   - Focus Vinyl and Orbital use `artworkVariant="vinyl-groove"` (`VINYL_GROOVE_LABEL_RADIUS = 338` / `418` = `80.86%`), 2 outer LP grooves (`inset-[2.8%]`, `inset-[6.4%]`), and outer-groove tonearm sweep (`-9.5°` to `-7.0°`), keeping both tonearm shaft (`r >= 358`) and stylus (`r = 389..412`) cleanly outside the `338` artwork rim. Standard mode retains `label` (`146/418` = `34.9%`).
4. **Independent Per-Mode Settings (`WIN-UI-05`):**
   - `NveListeningPreferences` stores isolated `standard`, `focus`, and `orbital` sub-objects, migrated safely from legacy flat booleans via `normalizeNvePreferences`.
   - `Escape` in Focus/Orbital closes popovers -> closes revealed sidebar -> restores hidden `controlsVisible` -> only then exits to `standard`.
5. **Interactive Artwork Seek Parallax (`WIN-UI-07`):**
   - Active `seekPreview` translates hero artwork via `translate3d(${Math.round(deltaRatio * 22)}px, 0, 0) scale(1.12)` (respecting `reducedMotionEffective`), eliminating edge gaps while keeping commit strictly on `pointerup`.
