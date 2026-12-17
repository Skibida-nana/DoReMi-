# UNIFIED_ORBITAL_MIRRORED_SPECTRUM_REPORT.md

- **Root Cause of R10 Imbalance:** `NveSpectrumCanvas.tsx` previously mapped `orbital-horizontal` sequentially (`0..1` left-to-right), concentrating high-energy bass on the left and tapering treble toward zero on the right, while heavy outer envelope strokes blended adjacent bars into a solid block.
- **Mirrored Mapping:** Added `computeMirroredSpectrumNormRange(index, barCount)` in `src/renderer/src/utils/audio-telemetry.ts`, mirroring frequency bands symmetrically around the horizontal center (`distFromCenter = |i - mid| / mid`) for identical left/right energy distribution on odd or even bar counts.
- **Visual Refinement:** 360 crisp vertical mirrored bars (`180` in power-saver) with perceptual outer-edge compensation (`1 + t0 * 0.42`) and removal of the heavy connected envelope stroke.
- **Fluid Wave:** 360° Orbital Fluid Wave remains untouched (`styleMode="fluid"`, `z-25`).
