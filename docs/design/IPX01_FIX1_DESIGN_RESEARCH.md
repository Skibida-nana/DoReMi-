# IPX-01 FIX1 — Design Research: Adaptive Cinematic Playback

## 1. Reference Analysis
- **Concept B — Eclipse**: Uses an oversized dark circular body pushed off-axis toward the upper/outer edge of the frame, creating dramatic negative space on the opposite diagonal for editorial typography and lyrics. Intentional cropping turns the disc into an architectural horizon rather than a centered widget.
- **Concept D — The Turntable**: Celebrates tactile analog materiality — matte black/graphite vinyl, concentric micro-groove bands, restrained specular sheen, and a precision tonearm.
- **ZYX Adaptive Geometry (`useGeo`)**: Anchors visible rim & safe interactive bounds first, then back-computes disc center and radius so intentional artistic cropping never collides with controls or text across arbitrary aspect ratios.
- **What NOT to Copy**: ZYX's exact UI layout, third-party artwork/assets, or rigid 1:1 coordinate constants. NỐT retains its own **Radial Lyrics**, **Radial Waveform Seekbar**, **Editorial Typography**, and **Orbital 360° Soundspace**.

## 2. Root Causes of IPX-01 Visual Issues
1. **100% Artwork Coverage**: Covering the entire disc in Picture Vinyl erased the vinyl material identity and made album covers with text/high-contrast patterns dominate the screen.
2. **1.8s/rev Rotation (`33⅓ RPM`)**: `lp-vinyl-rotor` had `animation-duration: 1.8s`. At oversized desktop scale, rotating 33 times per minute caused severe visual fatigue and dizziness.
3. **Bright Reflections & Backdrop**: `focus-artwork-ambient-wash` (`opacity 0.84–0.88`, `blur 10px`) + high-contrast specular conic sheen competed with track title and lyrics.
4. **Orbital Scale Imbalance**: Orbital's central disc was too small relative to its 360° spectrum ring, leaving excessive empty space above and between the disc and spectrum.

## 3. Selected Design Principles
- **Visual balance over mathematical symmetry**: Push Focus Vinyl to the **upper-right** (`centerX` near `0.78–0.88 * vw`, `centerY` near `0.18–0.28 * vh`), letting top and right edges crop intentionally while opening the lower-left and left-center for editorial typography, controls, and Radial Lyrics.
- **76% Artwork-to-Vinyl Ratio**: Expose **two distinct concentric vinyl groove bands** (outer band + inner band) in matte black/graphite (`#090A0D`–`#161920`) with subtle micro-grooves and a soft feathered transition into the artwork.
- **Slow, Hypnotic Adaptive Rotation**: Default `84s/rev` (range `52s–115s/rev` based on track energy/tempo metadata when available, or slow default without heavy audio analysis), smooth Web Animations API `playbackRate` adjustment without angle reset.
- **Layered Cinematic Lighting**: Lower background wash exposure (`-20%`), deepen vignette & contrast scrim, reduce specular reflection intensity (`-25%`), and adapt scrim darkness to artwork luminance while keeping Light Theme clean and legible.

## 4. Layout Options Evaluated
| Option | Strengths | Weaknesses | Verdict |
|---|---|---|---|
| **A. Eclipse-Dominant** | Bold upper-right silhouette, huge negative space | Vinyl grooves too subtle; feels like a dark circle rather than a turntable | Rejected |
| **B. Turntable-Dominant** | Full platter & deck visible | Too traditional/centered; wastes screen space, loses editorial drama | Rejected |
| **C. Hybrid Eclipse × Turntable** | Upper-right intentional crop + 76% artwork + 2 clear matte groove bands + lower-left editorial & radial lyrics | Requires careful left-side arc & tonearm geometry adaptation | **Selected** |

## 5. Responsive Risks & Mitigations
- **Small Windows (`1280×720`, `1366×768`)**: Reduce disc overflow & scale down title font size so Radial Lyrics (`5` lines) and Controls never clip.
- **Ultrawide (`3440×1440`, `5120×1440`)**: Cap active editorial stage width (`<= 1.9 * vh`) so upper-right disc and lower-left typography remain visually connected.
- **Radial Waveform & Lyrics on Left-Facing Arc**: When the disc sits upper-right, its visible rim faces **down-left** (`+95°` to `+195°` in standard screen angles, i.e., lower-left quadrant). Both the Radial Waveform Seekbar and Radial Lyrics adapt cleanly to this visible rim!
