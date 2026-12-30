# NỐT 2.0 — Windows MiniBar 3-Region Layout Geometry Report (HOTFIX-02)

## 1. Objective
Redesign the Windows MiniBar (`g:\Source code DoReMi\src\renderer\src\components\MiniPlayer.tsx`) to give the static waveform seekbar dedicated horizontal width and vertical legibility while preserving all existing playback and tool controls.

## 2. Implemented 3-Region Architecture (`h-[88px]`)
1. **Left Region — Track Identity:** Artwork thumbnail, track title, artist, audio format/bit-depth metadata, and Favorite toggle with proper `truncate` behavior.
2. **Center Region — Playback & Static Waveform:** 5 transport controls (Shuffle, Previous, Play/Pause, Next, Repeat) above a full-width non-compact `HybridWaveformSeekBar` flanked by current time and total duration (`tabular-nums`).
3. **Right Region — Playback Tools & Responsive Overflow:** Equalizer, Fade, Audio Lab, Queue, PiP, Volume slider, and Expand/Fullscreen; narrower viewports collapse secondary tools cleanly into a `MoreHorizontal` overflow menu without deleting any feature.

## 3. Visual QA Verification
- `01-minibar-library-dark-1440x900.png` (Dark 1440×900): **PASS** (Round 3A).
- `02-minibar-library-light-1440x900.png` (Light 1440×900): **PASS** (Round 3A).
- `03-minibar-library-dark-1280x720.png` (Dark 1280×720): **PASS** (Round 3B — clean Library layout, `(bé)` by Ngọt, full-width static waveform, zero clipping or overlap).
- `01-minibar-library-dark-1440x900-f1..f4.png`: **PASS** (zero-flicker waveform during playback).
