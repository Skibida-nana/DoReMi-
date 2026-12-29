# NỐT — Android Root Cause Analysis (`NOT_ANDROID_ROOT_CAUSE_ANALYSIS.md`)

- **Sprint:** NỐT Android UI/UX Research, Refinement & Engineering Sprint
- **Date:** 2026-12-29

---

## Traceability Matrix: Research Finding → Root Cause → Design Decision → Implementation → Test → Evidence

### 1. `AND-UI-01` — Now Playing Portrait Excessive Empty Space
- **Owner Feedback:** Large dead space between album artwork and track metadata in Portrait Now Playing.
- **Expected vs Actual:** Expected balanced `20–32dp` vertical rhythm; Actual measured `176dp` gap (`artwork.bottom=435` to `title.top=611` on `400×871dp`).
- **Root Cause:** `NowPlayingPage.tsx:2013` applied `flex-col items-center justify-between` on a `flex-1` full-height container with only 2 flex children (`now-playing-hero-column` and `now-playing-right-zone`), pushing all extra tall-screen height into the center gap.
- **Implemented Solution:** Replaced `justify-between` with `justify-center gap-5` and responsive clamped artwork sizing `clamp(200px, min(80vw, 40vh), 350px)`.
- **Validation Evidence:** `after-metrics.json`: `400×871dp` gap reduced from **`176dp` → `20dp`** (`-88.6%`); `360×640dp` gap **`21dp`** with zero control clipping.

### 2. `AND-UI-02` — High-Density Static Mirrored Waveform
- **Owner Feedback:** Coarse bar-chart seekbar; needs SoundCloud-style high-density hairline two-tier mirrored waveform from real audio.
- **Root Cause:** `MainActivity.kt` clamped Rust `waveformPeaks` to `128` bins; `use-track-waveform.ts` capped `SOURCE_ANALYSIS_BINS = 128`; `waveform-seek.ts` capped adaptive count to `132`; `HybridWaveformSeekBar.tsx` clamped to `72/92` thick `2.6px` single-tier bars in a `22px` canvas.
- **Implemented Solution:** Raised Rust/TS source bins to `360` with peak-preserving normalization + Catmull-Rom upsampling (`resampleWaveformPeakPreserving`), responsive hairline density (`200–380` Now Playing, `120–200` MiniPlayer), two-tier SoundCloud TV mirrored rendering (`64%` upper / `52%` lower reflection), monotonic `waveformGeneration` (`AtomicLong`) preventing stale worker overwrites, and `SUPERSEDED` retry sharing.
- **Validation Evidence:** `tests/android-ui-refinement.test.ts` (`AND-UI-02` PASS: transient preservation + quiet silence) & `after-metrics.json` (`waveformHeight: 56px`).

### 3. `AND-UI-03` — Interactive Artwork Seeking
- **Owner Feedback:** Album artwork should respond horizontally when dragging the waveform to seek.
- **Root Cause:** `HybridWaveformSeekBar` kept `dragTimeSec` internal without `onSeekPreview`; also Codex Round 0/1 caught inline callback identity cancellation and Orbital `<input type="range">` / `VinylTurntable` pointer-move seek spam.
- **Implemented Solution:** Added `onSeekPreview` via stable `onSeekPreviewRef` (`HybridWaveformSeekBar.tsx`), GPU-only `translate3d(±16px, 0, 0) scale(1.07)` artwork parallax (`NowPlayingPage.tsx`), single-commit-on-release for waveform, `VinylTurntable`, and Orbital range slider (`MobilePlaybackControls.tsx`), respecting `reducedMotion`.
- **Validation Evidence:** `after-metrics.json` (`transformDuringDrag: "matrix(1.07, 0, 0, 1.07, -10.1, 0)"`, `artworkMovedDuringDrag: true`, `transformAfterCancel: "translate3d(0px, 0px, 0px) scale(1)"`).

### 4. `AND-UI-04` — Focus Vinyl Audio Ring Geometry
- **Owner Feedback:** Audio ring did not cover the full visible vinyl circumference and sat detached below the disc.
- **Root Cause:** (A) `MobileFocusVinylView.tsx` scaled `VinylTurntable` by `VINYL_DISC_RADIUS` (`418`), so the outer platter (`434`) & deck rim (`448`) extended `~1.0718×R` outside `discRadiusPx`, causing `NveSpectrumCanvas` (`baseRadiusPx = R + 6`) to draw *inside* the deck rim. (B) `mobile-vinyl-geo.ts` clipped `halfSpec` to `±32°` (`18px` short of edges) and omitted angle overrides in Landscape/Controls-Hidden.
- **Implemented Solution:** Added `outerRimRadiusPx = round(R * VINYL_DECK_RADIUS / VINYL_DISC_RADIUS)`, set full `360°` spectrum (`-π/2..3π/2`, `symmetricArc: true`) across all modes, and set `arcRadiusPx = outerRimRadiusPx + 36` with `arcMaxExtendPx = 16` (`4+4+16 = 24 < 36-9 = 27`) so fluid peaks and thumb never collide.
- **Validation Evidence:** `tests/android-ui-refinement.test.ts` (`AND-UI-04` PASS) & `tests/m05-m06-design-and-theme.test.ts` (`M06 R03 & R09` PASS).

### 5. `AND-UI-05` — Scroll-to-Top Button Only Appearing at List Bottom
- **Owner Feedback:** Scroll-to-Top button only appeared after scrolling to the end of the list.
- **Root Cause:** `App.tsx` wrapped pages in `<div className="not-page-enter">` whose `animation-fill-mode: both` retained `transform: translate3d(0, 0, 0)` (`motion-tokens.css:191`), creating a CSS containing block that trapped `position: fixed` descendants (`LibraryBackToTopButton`) at `114px` from the bottom of the 3749px page!
- **Implemented Solution:** Mounted `LibraryBackToTopButton` in `App.tsx` **outside** `.not-page-enter` across all list/detail routes (`library`, `album-detail`, `artist-detail`, `playlist-detail`, `playlists`, `search`), bound to `mainScrollRef`, tuned threshold to `1.05× vh` (`scroll-helpers.ts`), and added `ResizeObserver` on `[data-testid="mini-player-wrapper"]`.
- **Validation Evidence:** `baseline-metrics.json` mid-list (`btnTop: 2463, inViewport: false`) → `after-metrics.json` mid-list (`btnTop: 650, btnBottom: 698, inViewport: true`, click → `scrollTop: 0`).

### 6. `AND-PERF-01` — Slow Artwork Loading in Library
- **Owner Feedback:** Album artwork appears slowly when scrolling down the library.
- **Root Cause:** `MainActivity.kt:1207` set `WebSettings.LOAD_NO_CACHE`; `/connect-artwork/` had 0 RAM/disk cache, 0 single-flight dedup, 0 album-key dedup, and `NotConnectClient.kt` rebuilt `SSLContext` per request via `executeWithFailover`; `ArtworkCacheManager.kt` lacked a `192px` thumb tier and used `ConcurrentHashMap` locks + unsafe `copyTo` fallback; `use-windowed-slice.ts` triggered React re-renders every 4px scroll.
- **Implemented Solution:** 12 MiB RAM `LruCache` + Disk cache (`192px` thumb / `768px` full), 64 striped locks, atomic rename, cached pinned `SSLSocketFactory`, read-only non-failover `fetchHostArtwork`, `isHostPaired` security check, `LOAD_DEFAULT`, 4-thread `artworkIo` single-flight dedup, `getCoverForTrack(id, 'thumb')` + 12-row prefetch + slice-equality guard.
- **Validation Evidence:** `meminfo` **199.47 → 138.60 MB PSS** (`-30.5%`), `gfxinfo p95` **150 → 73 ms** (`-51.3%`), warm LAN 40-track **4 ms** (`p50: 2 ms`), `kotlinCacheStats.memoryHits: 11`.

### 7. `AND-UI-06` — Android MiniPlayer Refinement
- **Owner Feedback:** MiniPlayer UI needed cleaner craft, proper touch targets, and landscape stability.
- **Root Cause:** Portrait had `36dp` prev/next buttons, `40dp` play/artwork, `16px` waveform hit box, and translucent text bleed; Landscape had `h-[52px]` row with two competing `w-full` siblings.
- **Implemented Solution:** Portrait `44dp` prev/next, `48dp` play/pause, `44dp` artwork (`10px` radius), `44px` compact waveform hit box, crisp `0.94` surface opacity; Landscape `h-[58px]` 3-column grid (`minmax(0,1.15fr) minmax(120px,1fr) auto`), updated `mobile.css` bottom reserves (`156px` / `74px`), and fixed `Playlists` tab right padding in `LibraryPage.tsx`.
- **Validation Evidence:** `after-metrics.json` (`prev: 44×44`, `play: 48×48`, `art: 42×42` inside `44dp` frame) & Visual QA PASS on Portrait/Landscape.
