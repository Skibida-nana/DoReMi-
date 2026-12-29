# NỐT 2.0 — Windows Geometry & Layout Audit

## 1. Measured Viewports (`capture-win-before-after-and-motion.mjs`)
| Case | Target Viewport | Outer Window (`dims`) | Route / Mode | Outcome |
| :--- | :--- | :--- | :--- | :--- |
| `01`–`09`, `12` | `1440×900` | `1456×939` | Standard / Focus / Orbital | PASS |
| `10-fullscreen` | `1920×1080` | `1920×1080` | Focus Vinyl Fullscreen | PASS |
| `11-small-window-1280x720` | `1280×720` | `1296×759` | Standard Small Window | PASS |
| `2560×1440`, Ultrawide, `125%/150%/200%` DPI | — | — | Desktop Scaling | `NOT_RUN` (single 1080p/100% test display) |

## 2. Vinyl Turntable & Tonearm Geometry (`src/renderer/src/utils/vinyl-geometry.ts`)
| Metric | Before (`label` everywhere) | After (`vinyl-groove` in Focus/Orbital) | Standard Mode (`label`) |
| :--- | :--- | :--- | :--- |
| `VINYL_DISC_RADIUS` | `418` (`1000×1100` viewBox) | `418` | `418` |
| `labelRadius` (Artwork) | `146` (`34.9%` of disc) | **`338` (`80.9%` of disc)** | `146` (`34.9%` of disc) |
| Outer Decorative Grooves | Multi-ring band | **2 crisp grooves** (`inset-[2.8%]`, `inset-[6.4%]`) | Classic multi-groove |
| Playing Tonearm Sweep | `+1°` to `+12°` (`r = 312..208`) | **`-9.5°` to `-7.0°`** (`stylus r = 412..389`, shaft `r >= 358 > 338`) | `+1°` to `+12°` |

## 3. Component Bounds, Clearance & Seekbar Height
- **Sidebar Clearance (`NowPlayingPage.tsx`):** `btn-now-playing-back`, `now-playing-standard-layout`, `now-playing-horizontal-spectrum-strip`, and `now-playing-bottom-bar` all shift/pad by `76px` (`220ms cubic-bezier(0.22, 1, 0.36, 1)`) when `ui.nowPlayingSidebarRevealed` is true.
- **Static Mirrored Waveform Seekbar (`HybridWaveformSeekBar.tsx`):** Hero container `h-8` (`32px`), canvas `h-[30px]`, horizon at `64%` (`19px` upper tier, `10px` lower reflection at `52%` ratio); MiniPlayer compact `h-5` (`20px`), canvas `h-[18px]`.
- **Lyrics Panel Mask (`NowPlayingLyricsPanel.tsx`):** Softened bottom fade gradient to `82%..98%` so `1280×720` retains 5 readable lines without hard edge clipping.
- **Error Banner (`PlaybackErrorBanner`):** Positioned at `top-14` in Focus/Orbital so top navigation buttons remain unobstructed.
