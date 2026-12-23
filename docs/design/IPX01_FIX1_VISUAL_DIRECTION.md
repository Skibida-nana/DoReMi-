# IPX-01 FIX1 — Visual Direction Specification

## Focus Vinyl 2.1 — Eclipse × Turntable
- **Composition**: Upper-right oversized vinyl (`centerX ~ 0.80–0.86 * stageW`, `centerY ~ 0.22–0.28 * vh`, disc diameter `~1.28–1.42 * vh`), intentionally cropped at top and right viewport edges.
- **Surface Materiality**:
  - `Picture Vinyl` (Default): Artwork covers `76%` of disc diameter with a soft edge vignette, revealing two concentric matte-black/graphite groove bands (`76%..88%` and `88%..100%`) with subtle micro-grooves and a restrained studio sheen (`opacity ~0.28`).
  - `Artistic Vinyl`: `76%` artwork blended with tonal dark graphite wash (`mix-blend-luminosity` + subtle radial tint) and visible groove bands.
  - `Classic Vinyl`: Traditional center label (`35%` diameter) with full-bleed matte black pressed grooves.
- **Radial Waveform & Lyrics**: Follow the visible **lower-left** arc of the upper-right disc, keeping Track Identity (upper/mid-left), Playback Controls (mid-left), and Radial Lyrics (lower-left/center-left) in protected safe regions with zero clipping.
- **Adaptive Rotation**: `52s–115s` per revolution (default `84s/rev`), smooth pause/resume deceleration/acceleration, zero angle reset on seek or mode switch.

## Orbital 2.1 — Expanded Soundspace
- **Central Disc**: `+22%` larger diameter (`~68–74%` of viewport height when Lyrics OFF), positioned centrally with tighter gap (`discRadius * 1.07 + 8px`) to the 360° Fluid Spectrum.
- **Identity**: Full Artwork Circle (no tonearm, no redundant progress ring), darker cinematic backdrop, preserved Horizontal Fluid Wave through disc center, and smooth unified left-shift when Lyrics are ON.

## Cinematic Lighting System
- **Background Wash**: Reduced exposure (`opacity 0.52–0.62` in Dark, `0.68` in Light) + deeper radial vignette (`rgba(8, 10, 15, 0.72)`).
- **Adaptive Exposure**: Bright artworks (`luminance > 0.55`) automatically receive stronger scrim damping; dark artworks (`luminance < 0.22`) preserve subtle ambient edge glow so the disc rim remains defined.
