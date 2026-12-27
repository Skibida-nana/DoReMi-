# NỐT 2.0 — DESIGN HERITAGE LOCK (`NOT_2_0_DESIGN_HERITAGE_LOCK.md`)

- **Document Status:** `ACTIVE_MANDATORY_CONTRACT` (Effective `M03-D00` through `M10` Stable Release)
- **Effective Date:** 2026-12-27 (Asia/Ho_Chi_Minh)
- **Authority:** Product Owner Official Post-G02 Decision (`Technical Architecture Approved — Design Evolution Required`)
- **Enforced Across:** `M03` (Shared Renderer Compatibility), `M04–M05` (Data & Host Integration), `M06` (Design Evolution Implementation), `M08–M10` (Integrated Regression & Physical UAT)
- **Companion Contract:** [`docs/release/NOT_PROTECTED_FEATURE_CONTRACT.md`](../release/NOT_PROTECTED_FEATURE_CONTRACT.md) & [`tests/fix1-protected-parity.test.ts`](../../tests/fix1-protected-parity.test.ts)

---

## 1. Official Product Owner Mandate

1. **Design Direction:** **`NỐT DESIGN EVOLUTION — Kế thừa bản sắc, cải tổ trải nghiệm.`**
   - NỐT 2.0 is an evolution of the existing NỐT product—removing Electron/Node architectural bottlenecks, preserving NỐT's hard-earned visual & experiential identity, and refining friction points—**not** a new generic app replacing the old NỐT.
2. **Governance Dispositions (`M03-D00`):**
   - **M02 Concepts A / B / C (`qa/design/not-2.0-m02-concepts/`):** **`RESEARCH_REFERENCES_ONLY`** (preserved strictly as historical research; **never** copied as production renderer).
   - **Full Concept Replacement:** **`REJECTED`**.
   - **Design Evolution Approach:** **`APPROVED`**.
   - **Protected Design Components:** **`LOCKED`** (cannot be simplified, flattened, or replaced without explicit per-component Product Owner approval).
   - **M06 Production Design:** Must execute strictly within this **Design Heritage Lock** and explicitly approved UX improvements.
   - **Information Architecture Proposals (`IA-DEC-01..03`):** **`NOT_AUTO_APPROVED`** (`PENDING_EXPLICIT_ITEM_EVALUATION`).

---

## 2. Platform Baseline Stratification (Windows Verified vs Android Partial/Defect State)

Per Product Owner mandate, **only Product Owner-accepted baselines are locked as heritage**. Known Android defects (`M02-U01` P0/P1 findings) must **never** be frozen as protected design.

| Surface | Windows Desktop (`v1.2.0` `daf0901` / R19 / `M01` `c1d8eeb`) | Android Phone (`M01-R11` `637f740`) | Heritage Lock Rule |
|---|---|---|---|
| **Focus Vinyl** | **ACCEPTED (`LOCKED`):** Left-cropped oversized platter (`~1.45–1.56× vh`), `~2/3` (`0.659`) visible center artwork label, top-entering right tonearm (`pivot 768,24`), 260-bar outer arc spectrum, FIX3 curved-arc 5/7/9-slot lyrics (`computeVinylRadialChordX`), 3-group right chord hierarchy. | **PARTIAL (`EVOLVE / FIX`):** Dark Portrait (`02`) & Dark Landscape (`08`) `MobileFocusVinylView` curved 72-bar rim scrubber + platter accepted in intent; **Light Mode (`05`, `11`) FAILS** (`#606169` muddy wash + invisible dark `Quay lại` over `from-black/45` scrim); mobile uses drawer lyrics (`NowPlayingLyricsPanel`) rather than desktop right-chord arc. | Lock Windows FIX3 geometry 100%; preserve Android dark platter + curved rim scrubber intent while fixing Android Light Mode scrim/contrast in M06. |
| **Orbital** | **ACCEPTED (`LOCKED` + 1 P0 bugfix):** Centered circular vinyl/artwork (`0.56 vw / 0.66 vh`), left-shift (`0.30 vw`) when `OrbitalMinimalLyrics` opens (`>=960px`), symmetric 360° 360-bar `NveSpectrumCanvas` (`variant="orbital"`) + optional `orbital-horizontal` wave. *(P0 defect: `PlaybackErrorBanner` at `bottom-[80px]` collides with title/artist — fix placement without altering Orbital geometry).* | **PARTIAL (`EVOLVE / FIX`):** Live 360° ring works, **but** default fallback artwork creates a blurred purple donut blob behind disc/controls (`03`, `06`, `09`, `12`) and Light Mode contrast fails. | Lock 360° ring + left-shift lyrics + mode distinction; fix error-banner collision & Android fallback-artwork purple blob / Light Mode contrast. |
| **Editorial Playlist Gallery** | **ACCEPTED (`LOCKED`):** Near-fullscreen 7-card staggered asymmetric 2D portrait stage (`getEditorialCardGeometry`, offsets `-3..+3`, stable DOM order by `itemIndex`) layered in front of `HomeEditorialTypography` (`YOUR MUSIC / YOUR WORLD`). | **ADAPTED (`EVOLVE`):** Mobile horizontal scroll-snap gallery exists (`HT`); Landscape MiniPlayer currently obstructs `Phát ngay`/`Xem danh sách` CTAs (**P0 defect**). | Lock Windows 7-card staggered editorial stage + Giant Typography 100%; fix Android landscape MiniPlayer clearance & polish mobile scroll-snap spacing. |
| **Standard Now Playing** | **ACCEPTED (`LOCKED` core / `EVOLVE` polish):** 3-zone desktop stage (`>=1120px`: left queue `26.5%`, center `VinylTurntable` + circular progress ring `~40%`, right track info + `HybridWaveformSeekBar` + lyrics `34%`), diagonal backdrop split (`±6.5%`). | **PARTIAL (`FIX` Light Mode):** Dark Portrait/Landscape (`01`, `07`) balanced; **Light Mode (`04`, `10`) FAILS** (`darkToneHex` leak & grey/purple blob). | Lock Windows 3-zone turntable + `HybridWaveformSeekBar` architecture; fix Android Light Mode theme resolution (`getEffectiveThemeMode`). |
| **MiniPlayer / Floating / NỐT Mini** | **ACCEPTED (`LOCKED` structure / `EVOLVE` contrast):** In-app floating pill (`h-[78px]`, max `1200px`, 5 Sample-2 transport buttons + `HybridWaveformSeekBar`) and standalone OS window `DesktopMiniPlayerApp` (`standard: 364×136`, `compact: 260×60`, always-on-top, `HybridWaveformSeekBar`). *(Fix dark translucent bleed-through & light warning text contrast).* | **ACCEPTED (`LOCKED` live wave / `FIX` layout):** 24-bar `MiniPlayerLiveWaveform` (`STG0-12` verified in R11 `13-miniplayer-portrait.png`); fix artist text flush spacing & Landscape Home CTA overlap. | Lock both Windows static-waveform MiniPlayers and Android 24-bar live-waveform MiniPlayer; never replace with plain range slider or generic OS popup. |
| **Library / Connect / Settings Chrome** | **FUNCTIONAL (`EVOLVE / REDESIGN` chrome):** Works functionally, but has 3 stacked pill bars, raw IPC error string on Connect, 9× `Sparkles` icons, ALL-CAPS header wrap. | **DEFECTIVE CHROME (`REDESIGN` header):** 6 stacked rows consume ~48% of mobile Library viewport; `Playlist` tab clips to `P`; mixed VI/EN strings; raw `<unknown>` tags. | Eligible for `EVOLVE` / `REDESIGN` in M06 using Unslop + TasteSkill without touching protected playback/gallery components. |

---

## 3. Detailed Protected Component Evidence & Specifications (Section 4 & 5)

### 3.1. Focus Vinyl (`UI02` / `F14`) — Status: **`LOCKED`**
- **Source Files:**
  - Windows: `src/renderer/src/pages/NowPlayingPage.tsx`, `src/renderer/src/components/VinylTurntable.tsx`, `src/renderer/src/components/FocusMinimalLyrics.tsx`, `src/renderer/src/components/NveSpectrumCanvas.tsx`, `src/renderer/src/utils/vinyl-geometry.ts`, `src/renderer/src/utils/focus-radial-layout.ts`, `src/renderer/src/utils/circular-progress.ts`, `src/renderer/src/utils/vinyl-swap-controller.ts`.
  - Android: `G:\NOT-Android-Phone\src\renderer\src\components\MobileFocusVinylView.tsx`, `src/renderer/src/utils/mobile-vinyl-geo.ts`.
- **Git References:** Windows `daf0901` (`v1.2.0`), `c1d8eeb` (`M01-R11`), `e67113e` (`M02`); Android `637f740`.
- **Baseline Screenshots:**
  - Windows Official FIX3 & M00: `docs/not-2.0/qa/screenshots/windows/05-focus-vinyl-dense-spectrum.png`, `qa/logs/fix3-final-visual-r2/focus-fix3-arc-1line-playing-dark.png`, `focus-fix3-arc-1line-paused-dark.png`, `focus-fix3-multiline-2line-dark.png`, `focus-fix3-multiline-4line-dark.png`, `focus-fix3-no-lyrics-dark.png`, `focus-fix3-unsynced-txt-dark.png`.
  - Android M01-R11: `docs/not-2.0/qa/r11/screenshots/android/02-focus-portrait-dark.png` (accepted dark portrait), `08-focus-landscape-dark.png` (accepted dark landscape); `05-focus-portrait-light.png` & `11-focus-landscape-light.png` (known Light Mode P0 contrast defect — **do not lock defect**).
- **Exact Geometry & Proportions (Windows Desktop):**
  - **Normalized SVG Coordinate Space:** `1100 × 1000` (`cx = 500, cy = 500`); `VINYL_RING_RADIUS = 482`, `VINYL_DECK_RADIUS = 448`, `VINYL_PLATTER_RADIUS = 434`, `VINYL_DISC_RADIUS = 418`, `VINYL_GROOVE_OUTER_RADIUS = 392`, `VINYL_GROOVE_INNER_RADIUS = 182`, `VINYL_LABEL_RADIUS = 146` (`label/disc = 34.93%`).
  - **Oversized Left-Cropped Disc Placement:** `discToViewportHeightRatio ≈ 1.45–1.56` on `>=1280px` (`focusDesiredDiscDiam = 1.50 * vh`, `1.28 * vh` below `1280px`); `focusCenterX = round(0.25 * focusLabelRadiusPx)` yielding **`~65.9%` (`~2/3`) visible circular center artwork area** (`visibleLabelAreaFraction ∈ [0.60, 0.75]`), `focusCenterY = round(0.505 * vh)`.
  - **Tonearm (Windows Accepted Baseline):** Top-entering upper-right pivot `(768, 24)` (`r = 546.3 > 482` so pivot crops naturally above viewport top in Focus mode); stylus base `(793, 636)` tracks inward monotonically from `+1°` (`r ≈ 312`) to `+12°` (`r ≈ 208`) strictly inside playable grooves `[182, 392]`; parks outside ring at `-20°` (`r ≈ 508`) when paused and `-26°` (`r ≈ 561`) during 8-phase disc swap. *(Android `MobileFocusVinylView` omits desktop tonearm on narrow mobile screens in favor of 72-bar curved arc scrubber).*
  - **Adaptive Progress Arc & 260-Bar Outer Spectrum:** Tight `focusArcRadiusPx = discRadiusPx + clamp(14, 0.02*vh, 24)` interactive SVG arc scrubber; `NveSpectrumCanvas` (`variant="arc"`, **`260` bars** normal / `136` power-saver) radiates outside the rim (`spectrumEnvelopeRadius = discRadiusPx + 138`).
  - **3-Group Right-Chord Radial Hierarchy (`computeFocusRadialLayout`):** All groups follow `computeVinylRadialChordX(y, cx, cy, guideRadius)` with minimum right content width `>= 460px` (`44% vw`):
    - *Group A (Track Identity):* Title (`clamp(52px, 4.4vw, 84px)`) + Artist (`clamp(21px, 1.55vw, 28px)`) shifted along chord by `artistRadialOffsetPx` with `3–6px` optical gap preserving Vietnamese diacritics.
    - *Group B (Playback Interaction):* 5 compact Sample-2 transport controls + horizontal progress readout anchored near disc equator.
    - *Group C (Curved Radial Lyrics — `FocusMinimalLyrics`):* Adaptive **`5 | 7 | 9` odd visible slots** centered on active LRC group (`slotDelta = 0`), non-uniform breathing gaps (`39 / 31 / 27 / 25 px`), per-slot radial X chord offset, per-slot font-size & opacity falloff, multiline height measurement without overlap, never fabricating fake boundary lines.
- **Responsive, Theme & Animation Contract:**
  - Single persistent mounted `VinylTurntable` DOM node across Standard/Focus/Orbital (`globalVinylMountCount` invariant — zero angle jump on pause/resume or mode switch); 8-phase `VinylSwapController` (`tonearm-lift → disc-lift → disc-exit → empty-platter → disc-enter → disc-settle → tonearm-drop → idle`).
  - Dark mode renders pressed obsidian vinyl LP; Light mode renders pearl-silver audiophile pressing (`themeMode === 'light'`), backed by `AdaptiveArtworkTheme` blur/scrim overlay; respects `reducedMotion`, `isWindowHidden`, and `uiQualityPreset`.
- **Interaction Contract:** Arc drag-to-seek (`pointerToSvgAdaptiveArcRatio`), click lyric line to seek (`onSeekToLine`), wheel/Up/Down manual lyric browse with `RotateCcw` auto-return (`3.8s`), inactivity control auto-hide.
- **Existing Limitations:** Right-edge 9-button utility strip on Windows is slightly dense; Android Light Mode Focus Vinyl (`05`, `11`) has low-contrast top scrim & muddy background.
- **Allowed to Optimize (`EVOLVE`):** Right-edge utility icon grouping/tooltips, Android Light Mode scrim/backdrop contrast, native Rust `Channel<TelemetryFrame>` spectrum feed replacing WebAudio analyser.
- **Strictly Forbidden (`LOCKED`):** **NEVER** replace Focus Vinyl with a generic 2-column layout (small disc on left + flat rectangular text lyrics on right); never remove curved-arc lyric offsets, 260-bar arc spectrum, oversized left-cropped disc ratio, or Windows top-entering tonearm.

---

### 3.2. Orbital (`UI03` / `F15`) — Status: **`LOCKED`**
- **Source Files:** `src/renderer/src/pages/NowPlayingPage.tsx`, `src/renderer/src/components/NveSpectrumCanvas.tsx`, `src/renderer/src/components/OrbitalMinimalLyrics.tsx`, `src/renderer/src/utils/focus-radial-layout.ts` (`computeUnifiedVinylPlacement`, `computeOrbitalLyricsRegionLayout`), `src/renderer/src/utils/audio-telemetry.ts`. (Mirrored in `G:\NOT-Android-Phone\src\renderer\src\pages\NowPlayingPage.tsx`).
- **Git References:** Windows `daf0901`, `c1d8eeb`, `e67113e`; Android `637f740`.
- **Baseline Screenshots:**
  - Windows: `docs/not-2.0/qa/screenshots/windows/06-orbital-lyrics-closed.png`, `07-orbital-lyrics-opened.png`.
  - Android: `docs/not-2.0/qa/r11/screenshots/android/03-orbital-portrait-dark.png`, `09-orbital-landscape-dark.png` (live 360° bars verified; fallback purple donut & Light Mode `06`/`12` flagged as defects to fix).
- **Exact Geometry & Proportions:**
  - **Lyrics Closed (Centered Stage):** `orbitalSizePx = max(280, min(round(0.56 * vw), round(0.66 * vh)))`, centered at `(0.50 * vw, 0.43 * vh)`.
  - **Lyrics Open on Desktop (`>= 960px` Left-Shift Stage):** `orbitalSizePx = max(260, min(round(0.44 * vw), round(0.62 * vh)))`, smoothly shifts left to `(0.30 * vw, 0.44 * vh)` while `OrbitalMinimalLyrics` occupies the right safe region (`computeOrbitalLyricsRegionLayout`) as a clean vertical 5/7/9-slot window with zero wave/footer collision.
  - **360° Spectrum Ring & Mirrored Horizontal Wave:** `NveSpectrumCanvas` (`variant="orbital"`, **`360` bars** normal / `160` power-saver) wraps 360° around the circular disc/artwork using **symmetric circular frequency folding** (`normPos = i <= half ? i/half : (N-i)/half`) to eliminate any 12-o'clock seam without fake data; accompanied by `variant="orbital-horizontal"` (`360` mirrored bars / `180` power-saver) where enabled by mode contract.
- **Responsive, Theme & Animation Contract:** GPU `translate3d + scale` transition from the same persistent `VinylTurntable` wrapper; supports `'bars' | 'fluid' | 'hybrid'` spectrum styles and `orbital-spectrum-toggle`; halts rAF sampling when paused/hidden/Pure Audio/reduced-motion after smooth residual decay.
- **Existing Limitations (To Fix Without Redesigning Geometry):** (1) Windows `PlaybackErrorBanner` at `bottom-[80px]` overlaps Orbital centered title/artist; (2) Android fallback default artwork blurs into a loud purple donut behind the ring.
- **Allowed to Optimize (`EVOLVE`):** Reposition `PlaybackErrorBanner` to non-occluding top/safe toast; replace fallback purple blur with neutral matte vignette when `artworkSource === 'default'`; feed real Rust FFT telemetry.
- **Strictly Forbidden (`LOCKED`):** Never simplify Orbital into Standard Now Playing with a static decorative ring; never use random/fake spectrum bars; never remove symmetric 360° ring or desktop left-shift lyrics choreography.

---

### 3.3. Editorial Playlist Gallery & Giant Typography (`L15` / `U01` / `F01`) — Status: **`LOCKED`**
- **Source Files:** `src/renderer/src/components/EditorialPlaylistGallery.tsx`, `src/renderer/src/components/HomeEditorialTypography.tsx`, `src/renderer/src/utils/gallery-motion.ts`, `src/shared/utils/editorial-typography.ts`, `src/renderer/src/utils/editorial-font-loader.ts`.
- **Git References:** Windows `daf0901`, `c1d8eeb`, `e67113e`.
- **Baseline Screenshots:** `docs/not-2.0/qa/screenshots/windows/10-home-dark.png`, `qa/logs/fix3-final-visual-r2/home-dark.png`, `home-light.png`.
- **Exact Geometry, Layering & Motion:**
  - **Strict 5-Layer Z-Stack:** (1) Home Base Surface → (2) Dynamic Artwork/Accent Glow or Custom Wallpaper → (3) `HomeEditorialTypography` (`z-10`, `pointer-events: none`, upper line `YOUR MUSIC` + lower line `YOUR WORLD` or user custom text/TTF/OTF/WOFF/WOFF2 font, theme-clamped opacity `0.11..0.26` Light / `0.12..0.28` Dark) → (4) **7 Staggered Portrait Playlist Cards** partially overlapping typography → (5) Floating Gallery Controls & Dot/Quick-Jump Strip.
  - **7-Slot Asymmetric Portrait Card Geometry (`getEditorialCardGeometry`):** Base hero card `308 × 424 px` (`0.8×` compact `<1260px`, responsive `galleryScale ∈ [0.76, 1.40]`; `7` slots `>=1080px`, `5` slots `<1080px`):
    - `offset 0` (Hero): `(0, 0)`, `scale 1.00`, `rotate 0°`, `zIndex 40`, `opacity 1.00`, `brightness 1.00`
    - `offset -1 / +1`: `(-252, +24)` / `(+252, -18)`, `scale 0.76`, `rotate -2.2° / +2.2°`, `zIndex 30`, `opacity 0.94`
    - `offset -2 / +2`: `(-446, -16)` / `(+446, +28)`, `scale 0.625`, `rotate -3.5° / +3.5°`, `zIndex 20`, `opacity 0.80`
    - `offset -3 / +3`: `(-618, +22)` / `(+618, -14)`, `scale 0.54`, `rotate -4.2° / +4.2°`, `zIndex 10`, `opacity 0.56`
    - `offset ±4` (Offstage wings): `(∓772, +30/-22)`, `scale 0.46`, `opacity 0` for wrap-around entry.
  - **DOM Stability Invariant (`buildStableEditorialRenderList`):** Children remain sorted strictly by `itemIndex` (keyed by `playlist.id`), **never** by `slotIndex`, guaranteeing `0` `parent.insertBefore()` detaches and symmetric `480ms cubic-bezier(0.22, 1, 0.36, 1)` GPU transitions on both Previous and Next.
- **Interaction Contract:** `ArrowLeft` / `ArrowRight` / `Enter` keyboard navigation (ignored inside inputs), click flanking card to focus, click center hero or Play CTA to play/open playlist, `+` create playlist, 2×2 collage cover fallback.
- **Allowed to Optimize (`EVOLVE`):** Replace `transition-all` on pagination dots with explicit properties; remove `Sparkles` icon on adjacent Home mix buttons; remove idle purple wash when neutral accent is active.
- **Strictly Forbidden (`LOCKED`):** Never replace the 7 staggered asymmetric portrait cards with a flat uniform carousel or 3/4-column card grid; never squeeze the Gallery into a narrow boxed dashboard column; never remove `HomeEditorialTypography` layering behind the cards.

---

### 3.4. Additional Protected Heritage Components (Section 4.4)

| # | Component | Source Files & Git Ref | Baseline Evidence | Geometry, Behavior & Contract | Status & Guardrail |
|---|---|---|---|---|---|
| **4.4.1** | **Brand Wordmark `nốt.` & Monogram `n.`** | `src/renderer/src/assets/brand/NotBrandMark.tsx`, `build/icon.ico` (`10` sizes `16..256px`), `assets/branding/*` (`daf0901`) | `10-home-dark.png`, `BIA_01_IMPLEMENTATION_REPORT.md` | Self-contained outlined SVG paths (`viewBox 480×256` wordmark, `256×256` squircle `rx=54` monogram with optical small-size `<=24px` stem/dot tuning) + signature Warm Stone period `.` (`#A69B87`). Zero live `<text>` font dependency. | **`LOCKED`** — Keep exact outlined geometry & `.` signature across app, tray, MiniPlayer, and installer. |
| **4.4.2** | **Adaptive Glass, Custom Background & Theme/Accent System** | `src/shared/types/stage5.ts`, `src/renderer/src/utils/theme-presets.ts`, `adaptive-artwork.ts`, `src/main/services/system-appearance-service.ts`, `styles/index.css` (`daf0901`) | `08-now-playing-standard-maximized.png`, `09-now-playing-standard-light.png`, `15-settings.png`, `fix1-protected-parity.test.ts` | 7-layer personalization: `themeMode` (`dark`/`light`) + `themeFollowSystem` (`effectiveThemeMode`), 6 presets + custom hex (`resolveUserAccentPalette` auto WCAG `lightSafeHex` darkening), `appearancePreset` (`crystal`/`frosted`/`ambient`/`solid`/`custom`), `surfaceOpacity`, `backgroundBlurPx`, `backgroundOverlayOpacity`, custom image/color wallpaper, `dynamicAlbumColors`. | **`LOCKED` capability / `EVOLVE` default chrome** — Keep all user personalization & OS theme sync; fix Android `themeFollowSystem` gaps & calm default functional-page purple wash. |
| **4.4.3** | **Hybrid Static Waveform SeekBar** | `src/renderer/src/components/HybridWaveformSeekBar.tsx`, `src/renderer/src/utils/waveform-seek.ts`, `not_windows_audio::compute_waveform_peaks` (`daf0901`, `e67113e`) | `01-floating-player-static-waveform.png`, `02-desktop-mini-static-waveform.png`, `03-now-playing-standard-dark.png` | `256` source bins resampled adaptively to container width (`computeAdaptiveWaveformBarCount`), bounded LRU `sharedWaveformCache` keyed by `(trackId, mtime, size)`, pointer drag + hover preview + keyboard seek, **zero idle rAF loop** (repaints only on resize/progress/hover/theme), `350ms` debounce + cancellation on rapid skip. In Tauri M03+, powered directly by pure-Rust `compute_waveform_peaks` (`0` FFmpeg). | **`LOCKED`** — Never downgrade to a flat `<input type="range">` slider in Now Playing, Floating Player, or Desktop MiniPlayer. |
| **4.4.4** | **Floating MiniPlayer, Desktop `NỐT Mini` & Android Live MiniPlayer** | Win: `MiniPlayer.tsx`, `DesktopMiniPlayerApp.tsx`, `mini-player-window.ts`, `src/shared/types/mini-player.ts`. Android: `G:\NOT-Android-Phone\src\renderer\src\components\MiniPlayer.tsx` (`daf0901`, `637f740`) | Win: `01-floating-player-static-waveform.png`, `02-desktop-mini-static-waveform.png`. Android: `r11/screenshots/android/13-miniplayer-portrait.png` | **Win In-App Floating Pill:** `78px` height, `rounded-full`, hidden on `now-playing`, 5 Sample-2 controls + `HybridWaveformSeekBar` + volume + Pin-to-Mini. **Win `NỐT Mini` Secondary Window:** `standard` (`364×136`) & `compact` (`260×60`), frameless translucent glass, always-on-top pin, monotonic `generation` guard, `resolvePreservedMiniPlayerWaveform`, **zero secondary AudioEngine**. **Android MiniPlayer:** 24-bar `MiniPlayerLiveWaveform` reacting to live audio & settling on pause/silence. | **`LOCKED` architecture & layout / `EVOLVE` contrast** — Port `NỐT Mini` to Tauri secondary `WebviewWindow` sharing single Rust `PlaybackEngine`; fix dark translucent text bleed & Android landscape overlap. |
| **4.4.5** | **Quick EQ A/B & Audio Lab Controls** | `src/renderer/src/components/QuickEqPopover.tsx`, `src/renderer/src/pages/AudioLabPage.tsx`, `src/shared/utils/audio-dsp.ts` (`daf0901`) | `04-now-playing-quick-eq-open.png`, `14-audio-lab.png` | `292px` anchored popover in Now Playing: master Enable/Bypass toggle, instant **Slot A / Slot B** comparison segmented switch, scrollable preset list, and 1-click jump to `Audio Lab` (10-band Graphic + 8-band Parametric EQ + Preamp + ReplayGain + Pure Audio bypass). | **`LOCKED` workflow / `EVOLVE` touch targets** — Wire directly to Rust `not-audio::dsp::Processor` in M03; enlarge Android trigger to `>=48dp` in M06. |
| **4.4.6** | **Synchronized Lyrics & Multi-Encoding Engine** | `FocusMinimalLyrics.tsx`, `OrbitalMinimalLyrics.tsx`, `NowPlayingLyricsPanel.tsx`, `lyrics-parser.ts`, `lyrics-encoding.ts` (`daf0901`) | `05-focus-vinyl-dense-spectrum.png`, `07-orbital-lyrics-opened.png`, `focus-fix3-multiline-*.png` | Priority `Custom > Sidecar .lrc > Embedded > None`; encodings `Auto / UTF-8 / UTF-16LE / UTF-16BE / Shift_JIS / GB18030 / EUC-KR / Big5`; CJK/VN `1.72` line-height; click-to-seek, wheel browse with `3.8s` auto-return, honest empty/unsynced TXT fallback (never faking timestamps). | **`LOCKED` behavior** — Preserve multi-encoding & all 3 mode presenters. |
| **4.4.7** | **Playback Gestures & Shortcuts** | `NowPlayingPage.tsx`, `EditorialPlaylistGallery.tsx`, `App.tsx`, `tauri-plugin-global-shortcut` (`daf0901`, `637f740`, `e67113e`) | `NOT_2_0_M02_INTERACTION_CONTRACT.md` | Desktop: `Space` Play/Pause, `ArrowLeft/Right` Gallery/Seek, OS Media Keys (`MediaPlayPause/Next/Previous`), SMTC, circular/arc/waveform pointer scrubbing. Android: swipe mode/dismiss gestures + explicit accessible Back/mode buttons. | **`LOCKED` contract / `FIX` bug** — Fix duplicate `keydown` listener in `App.tsx`; ensure single authority with SMTC. |

---

## 4. Master Component Governance Classification (`LOCKED` / `EVOLVE` / `REDESIGN`)

| Tier | Definition | Components Covered |
|---|---|---|
| **`LOCKED`** | Signature identity & geometry. **Cannot** alter layout structure, geometric ratios, motion choreography, or core interaction without explicit Product Owner sign-off. | • **Focus Vinyl** (Windows left-cropped `1.45–1.56× vh` disc, `~2/3` visible label, top-entering tonearm, 260-bar arc spectrum, FIX3 5/7/9 curved-arc lyrics)<br>• **Orbital** (Centered / `0.30 vw` left-shifted circular stage, symmetric 360° 360-bar spectrum ring, right-region vertical `OrbitalMinimalLyrics`)<br>• **Editorial Playlist Gallery** (7 staggered portrait cards `-3..+3`, stable DOM `itemIndex` order, `HomeEditorialTypography` behind cards)<br>• **Brand Marks** (`NotSymbol` `n.` & `NotWordmark` `nốt.` with `#A69B87` Warm Stone `.`)<br>• **Hybrid Static Waveform SeekBar** (`HybridWaveformSeekBar` across Standard, Floating MiniPlayer, and `NỐT Mini`)<br>• **`NỐT Mini` / Floating MiniPlayer** (`364×136` standard & `260×60` compact dual-mode floating window + in-app `78px` floating pill + Android 24-bar live waveform)<br>• **Quick EQ Slot A/B** comparison workflow & **Adaptive Glass / System Theme** user customization |
| **`EVOLVE`** | Upgrade craft, contrast, spacing, copy, and native Rust data binding **on top of** the existing layout without losing NỐT identity. | • **Standard Now Playing** (keep 3-zone turntable stage; fix mixed EN/VI strings & Android Light Mode theme leak; show honest Rust Signal Path)<br>• **Orbital / Focus Overlays** (move `PlaybackErrorBanner` out of Orbital title zone; neutral matte fallback when default artwork is active; fix Android Light Mode top scrim)<br>• **MiniPlayer Surface Contrast** (raise dark backdrop opacity floor to stop underlying card text bleed; fix light warning contrast; clear Android landscape CTAs)<br>• **Audio Lab & Track Analyzer (`ACRA`)** (bind directly to Rust `not-audio` DSP & `Channel<AnalyzeProgress>`, honest 4-layer signal path)<br>• **Sidebar & Top Chrome** (harmonize icon sizes/labels, remove `transition-all` & `Sparkles` icons, unify `4px` spacing & border-radius scale) |
| **`REDESIGN`** | Reorganize cluttered functional chrome where UX defects are proven by M02 audit, **provided zero `LOCKED` components are broken**. | • **Android Library 6-Row Header Bloat** (collapse 6 stacked mobile rows taking 48% viewport into clean `<=3` rows with `>=48dp` targets & unclipped tabs)<br>• **Desktop Library Filter/Header Chrome** (consolidate 3 stacked pill bars above Track 1 into a calm unified filter/search/sort bar)<br>• **Connect / Server Page Error & Status UX** (replace raw IPC stack traces & purple glow orb with calm human-readable Host/Client cards + collapsible `Nâng cao`)<br>• **Empty / Loading / Error / Offline States** (consistent Vietnamese copy, `<unknown>` normalization, friendly error codes) |

---

## 5. Rules for Applying `Unslop`, `TasteSkill`, and M02 Concept References (Section 6)

1. **Hierarchy of Authority:** `NOT_PROTECTED_FEATURE_CONTRACT.md` + `NOT_2_0_DESIGN_HERITAGE_LOCK.md` **strictly override** any generic heuristic in `unslop` or `design-taste-frontend` (`Taste Skill 2.6`).
2. **Permitted Role of `Unslop` (Damir Sokolovsky, CC-BY-4.0):**
   - Eliminate duplicate metadata/actions, unnecessary clicks, UI overflow/clipping, broken Light/Dark contrast, off-grid spacing/radii, raw error strings, decorative `Sparkles` icons on non-AI buttons, `animate-pulse` on static badges, and functional-screen purple radial blobs.
3. **Permitted Role of `Taste Skill 2.6` & `taste-copywriting`:**
   - Elevate composition, visual hierarchy, album artwork framing, Vietnamese/CJK typography rhythm, surface material restraint, purposeful GPU-only motion (`transform`, `opacity`), and concise natural Vietnamese interface copy.
4. **Permitted Reference Borrowings from M02 Concepts A / B / C (Reference Only — Never Wholesale Copy):**
   - Editorial typographic hierarchy, clean 1-row `Local / Host` source filter, `Ctrl+K` Quick Search ergonomics, crisp keyboard shortcut affordances, **optional** on-demand Queue Inspector, **optional** on-demand honest Signal Path popover, and calm progressive-disclosure Connect flow.
   - **Prohibition:** Do **not** turn Signal Path, Queue, or Host status into permanent fixed panels across the entire application without an explicit UX reason and Owner approval.

---

## 6. Mandatory Visual Regression Matrix (M03–M10)

Every renderer/shell integration milestone (`M03-R09`, `M06`, `M08`, `M10`) must verify protected components against the baseline screenshots across:
1. **Desktop Viewports:** Minimum supported window (`1024 × 680`), HD (`1280 × 720`), Full HD (`1920 × 1080`), and **Fullscreen**.
2. **Windows DPI / Scaling Factors:** `100%` (`1.0`), `125%` (`1.25`), and `150%` (`1.5`).
3. **Themes & Modes:** Dark Mode & Light Mode (+ System Follow) across **Editorial Playlist Gallery**, **Standard Now Playing**, **Focus Vinyl**, **Orbital (Lyrics Closed & Opened)**, **In-App Floating MiniPlayer**, and **Standalone `NỐT Mini` (`364×136` & `260×60`)**.
4. **Platform Migration Rule:** If WebView2 / Tauri CSS rendering introduces any layout shift compared to Electron Chromium, fix the **CSS / WebView2 compatibility root cause** first—never alter protected NỐT design to work around a platform difference.


---

## M04-R20 Expansion — Full Stable v1.2.0 Renderer & UX Heritage Lock (2026-12-27)

Per Product Owner ruling (`M04-R20`):
- **Scope Expanded Beyond 3 Components:** Design Heritage Lock now protects the **entire Windows Stable v1.2.0 (`daf0901`) Shared Renderer, App Shell, Liquid Glass system, and UX journeys**, not only Focus Vinyl, Orbital, and Editorial Playlist Gallery.
- **Locked Elements Added:**
  - `App.tsx` + `Sidebar.tsx` (76px theme-aware glass rail + Now Playing auto-hide) + `TopHeader.tsx` (`nốt.` + Back/Forward history).
  - `HomePage.tsx` (`Nghe gì hôm nay?`, `Chọn nhanh`) & `PlaylistsPage.tsx` (`EditorialPlaylistGallery`).
  - `NowPlayingPage.tsx` Standard mode (`CrossfadeArtwork` — NO vinyl platter or tonearm), Focus Vinyl mode, and Orbital mode.
  - Liquid Glass layered surfaces (`.lp-glass-panel`, `.lp-glass-pill`, `lp-ambient-layer`, custom background blur/overlay, Dark/Light/OS themes) and `DesktopMiniPlayerApp` (`NỐT Mini`, transparent bottom-right).
  - Strict separation of developer QA diagnostics from user-facing UI.

---

## M05 Lock Update — M04-R20 Owner Visual UAT Sign-off (2026-12-27)

```text
M04-R20 OWNER VISUAL UAT
12 PASS / 0 FAIL / 0 NOT_RUN
```

- **Official Renderer Baseline Locked:** `M04-R20` (`7e1eafc`) shared renderer (`src/renderer/src/app/App.tsx` + `tauri-m04/src/api/tauri-lossless-api.ts`) is hereby locked as the official desktop UI baseline for M05+.
- **Approved Surface List:** Home, Sidebar & navigation, Editorial Playlist Gallery, Standard Now Playing, Focus Vinyl, Orbital, Liquid Glass, Transparency, Background/blur/overlay, Theme/accent, Floating Player & MiniPlayer, white-box removal, and QA label removal from main UI.
- **M05 Non-Regression Rule:** Concept A/B/C remain research references only. M05 Host–Client network integration must not alter approved M04-R20 layout geometry or visual hierarchy.
