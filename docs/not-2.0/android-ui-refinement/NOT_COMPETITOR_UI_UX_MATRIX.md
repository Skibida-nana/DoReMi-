# NỐT — Competitor UI/UX Matrix (`NOT_COMPETITOR_UI_UX_MATRIX.md`)

- **Sprint:** NỐT Android UI/UX Research, Refinement & Engineering Sprint
- **Date:** 2026-12-29
- **Epistemic Tagging:** `[VO]` Verified observation · `[RI]` Research inference · `[DH]` Design hypothesis

---

## 1. Primary & Secondary Competitor Matrix

| Dimension | SoundCloud (Mobile & TV) | Poweramp (Android) | Spotify / Apple Music (Android) | ZYX / ZYXX (Mobile) | NiQMelo / Plexamp | NỐT Android (Target Refinement) |
|---|---|---|---|---|---|---|
| **Now Playing Hierarchy** | Artwork-led upper stage; waveform seekbar is primary visual anchor `[VO]` | Audio-focused; static waveform + hi-res badge (`kHz/bit`) directly below artwork `[VO]` | Compact vertical rhythm: 16–24dp artwork-to-title gap; zero dead void `[VO]` | Immersive portrait vinyl stage with tinted ambient backdrop `[VO]` | Minimalist audiophile stage; UltraBlur artwork backdrop + crisp metadata `[VO]` | Balanced portrait rhythm (`20–24dp` artwork→title, zero dead chasm); two-pane Landscape `[VO]` |
| **Artwork Presentation & Seek Interaction** | Horizontal artwork response synchronized with waveform scrub on Mobile `[VO]` | Large square/rounded-square cover with tap/swipe gestures `[VO]` | Centered 1:1 artwork (`~80–86vw`), `16–20dp` radius `[VO]` | Vinyl platter with rotating center label & ambient glow `[VO]` | Crisp 1:1 cover, subtle blur halo, zero edge clipping `[VO]` | `1:1` artwork (`20px` radius) + GPU `translate3d(±16px) scale(1.07)` parallax on waveform scrub `[VO]` |
| **Waveform Seekbar** | **Two-tier mirrored high-density hairline** (SoundCloud TV); accent played vs neutral unplayed `[VO]` | Static full-track envelope seekbar; zero animation `[VO]` | Simple linear scrubber (Spotify/Apple) `[VO]` | Curved arc time bar around vinyl `[VO]` | Sonic-analyzed loudness waveform seekbar (Plexamp) `[VO]` | **Two-tier mirrored hairline** (`200–340` Portrait / `280–400` Landscape / `120–200` MiniPlayer), real peaks `[VO]` |
| **Vinyl & Audio Ring** | N/A | Circular/radial visualizer options `[VO]` | Canvas/video loops (Spotify) `[VO]` | Rotating disc with curved rim progress & ambient smoke `[VO]` | Classic/spectrum visualizers `[VO]` | PO-locked Focus Vinyl disc + **full 360° outer-rim FFT audio ring** (`outerRimRadiusPx + 4px`) `[VO]` |
| **MiniPlayer** | Compact bottom bar with play/pause + track info `[VO]` | Sleek persistent bottom bar with mini seek/wave `[VO]` | `~64–76dp` pill/bar above bottom nav; `>=48dp` touch targets `[VO]` | Apple Music-style floating dock `[VO]` | Compact translucent bar `[VO]` | `76dp` Portrait (`44dp` art, `>=44–48dp` targets, 16dp mirrored wave); `58dp` Landscape 3-zone grid `[VO]` |
| **Library & Artwork Cache** | Remote CDN thumbnails with disk/memory cache `[VO]` | Dedicated Album Art Cache + folder-scoped scanner; smooth fling `[VO]` | Aggressive thumbnail tiering + prefetch `[VO]` | Local/library thumbnails `[VO]` | Dedicated server/local thumbnail tier + memory LRU `[VO]` | **2-tier RAM 12 MiB LRU + Disk (`192px` thumb / `768px` full) + album-key dedup + `LOAD_DEFAULT`** `[VO]` |
| **Scroll Behavior** | Virtualized feed + quick top return `[VO]` | Fast-scroller thumb + alphabetical index `[VO]` | Virtualized lists `[VO]` | Standard list scroll `[VO]` | Virtualized large library `[VO]` | Windowed slice + **shell-mounted Scroll-to-Top** at `1.05× vh` (`48×48dp`, clears MiniPlayer+Nav) `[VO]` |
| **Responsive Layout** | Mobile portrait + TV two-pane landscape `[VO]` | Phone portrait/landscape + Android Auto `[VO]` | Adaptive portrait/landscape/tablet `[VO]` | Portrait-first `[VO]` | Phone + desktop/headless `[VO]` | 5 viewport families (`compact-portrait`..`expanded`), safe-area insets, Landscape 2-pane `[VO]` |
| **Accessibility** | High-contrast orange/white; large scrub hit area `[VO]` | Configurable skins; high-res text `[VO]` | `>=48dp` transport targets; TalkBack labels `[VO]` | Dark/light themes `[VO]` | Clean contrast `[VO]` | MD3 `>=48dp` targets, WCAG 2.2 SC 2.5.7 single-pointer tap-to-seek, `prefers-reduced-motion` `[VO]` |
| **Distinctive Strengths** | Iconic mirrored waveform + tactile scrub feedback `[VO]` | Audio fidelity transparency + fast large-library cache `[VO]` | Effortless one-handed portrait proportions `[VO]` | Atmospheric vinyl immersion `[VO]` | UltraBlur + sonic waveform `[VO]` | **Editorial identity + Focus Vinyl 360° + Real-peak mirrored waveform + Zero-compromise lossless** `[VO]` |
| **Weaknesses to Avoid** | Fixed brand orange clashes with album palettes `[RI]` | Dense technical skin clutter `[RI]` | Generic flat linear scrubber lacks track structure `[RI]` | Heavy blur/smoke hurts low-end GPU `[RI]` | Requires Plex server `[VO]` | Avoided: no fake bars, no heavy purple glow blobs, no crowded desktop chrome on phone `[VO]` |

---

## 2. Additional Reference Notes (Musicolet, foobar2000 Mobile, Oto Music, AIMP, TIDAL)

- **Musicolet / Oto Music (`[VO]`):** Clean Material 3 spacing on 4dp/8dp grid, `48×48dp` icon touch targets with `16–20dp` visual glyphs, and unobtrusive floating scroll-to-top / fast-scroll affordances in long offline lists.
- **foobar2000 Mobile / AIMP (`[VO]`):** Honest codec/sample-rate/bit-depth readouts without marketing fluff; strict separation between audio decoding thread and UI artwork decoding.
- **TIDAL (`[VO]`):** Minimalist typography hierarchy (`Title` bold, `Artist` secondary, `Format` muted tabular mono) directly below album art with tight vertical grouping.
