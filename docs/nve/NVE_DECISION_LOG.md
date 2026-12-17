# NVE_DECISION_LOG.md — Architectural & Design Decisions

## NVE-D01..D06
- Preserved `docs/nve/` continuity, `BoundedAudioTelemetrySession`, borderless control system, and `resolveAdaptiveWaveformColor()`.

## NVE-D07 (2026-12-17) — Protected Approved NỐT Visual Identities (Section 33)
The following design elements are explicitly protected and must not be replaced without Product Owner authorization:
1. Restored classic Left/Center/Right playback bar (`now-playing-bottom-bar`).
2. Floating Mini Player identity (`MiniPlayer.tsx`).
3. Editorial seven-card Playlist Gallery (`EditorialPlaylistGallery.tsx`, `gallery-motion.ts`).
4. `YOUR MUSIC / YOUR WORLD` slogan (`HomeEditorialTypography.tsx`).
5. Original immersive Focus Vinyl composition (`FocusMinimalLyrics.tsx`, `focus-radial-layout.ts`).
6. Orbital Fluid Wave (`NveSpectrumCanvas.tsx` `styleMode: 'fluid'`).

## NVE-D08 (2026-12-17) — FIX6 Soundwave Envelope, Fractional Bin Interpolation & 2-State Orbital Lyrics
- Focus Vinyl reserves outer waveform envelope clearance (`discRadiusPx + 110`) via `reserveSpectrumClearance` when Focus soundwave is active, preserving 100% of baseline Focus Vinyl geometry when disabled.
- Horizontal, Focus, and Orbital spectrum bars sample real FFT telemetry via `sampleInterpolatedSpectrumBar()` (fractional linear interpolation for `< 1.5` bin bands + weighted peak/average for wider upper bands) with zero synthetic data.
- Orbital Mode enforces protected `styleMode="fluid"` and moves the entire record + tonearm + progress ring + Fluid Wave assembly synchronously left when borderless right-side lyrics are toggled open.
