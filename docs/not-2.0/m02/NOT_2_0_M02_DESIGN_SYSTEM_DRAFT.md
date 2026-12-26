# NỐT 2.0 M02 — Design System Draft (M02-U05)

A unified three-layer token architecture (`Primitive → Semantic → Component`) shared across Windows (Tauri 2) and Android Phone (WebView + Kotlin), supporting all 3 concepts via lightweight theme-variant overrides while enforcing **Unslop** + **TasteSkill 2.6** discipline.

## 1. Color Token System (Dark & Light, WCAG AA ≥ 4.5:1 Verified)

| Semantic Token | Concept A (Warm Editorial) Dark / Light | Concept B (Analog Obsidian) Dark / Light | Concept C (Studio Graphite) Dark / Light | Usage Rule |
|---|---|---|---|---|
| `--bg-deep` | `#11100E` / `#EFEBE2` | `#0C0C0D` / `#EBE8E0` | `#0F1012` / `#F2F3F5` | Sidebar rail, waveform well, bottom nav backing |
| `--bg-page` | `#161513` / `#F7F4EE` | `#121213` / `#F4F2EC` | `#141416` / `#FAFAFA` | Primary page canvas (Functional screens NEVER get idle purple wash) |
| `--bg-surface` | `#1D1B18` / `#FDFBF7` | `#19191B` / `#FFFFFF` | `#1A1B1E` / `#FFFFFF` | Cards, table header, modals, popovers |
| `--bg-raised` | `#272420` / `#EDE8DC` | `#232326` / `#EFECE4` | `#24262B` / `#F0F1F4` | Active nav row, hover surface, secondary buttons, inputs |
| `--bg-miniplayer` | `rgba(22,21,19,0.94)` / `rgba(253,251,247,0.95)` | `rgba(18,18,19,0.94)` / `rgba(255,255,255,0.95)` | `rgba(20,21,24,0.95)` / `rgba(255,255,255,0.96)` | Contrast floor `>= 0.92` eliminates page text bleed-through |
| `--border-hairline` | `rgba(239,233,222,0.09)` / `rgba(31,27,22,0.10)` | `rgba(237,237,237,0.08)` / `rgba(23,23,23,0.10)` | `rgba(237,237,237,0.08)` / `rgba(17,24,39,0.09)` | Quiet 1px borders; zero neon outlines |
| `--text-primary` | `#EFE9DE` / `#1F1B16` | `#EDEDED` / `#171717` | `#EDEDEF` / `#141518` | Titles, active items (`>= 12:1` contrast) |
| `--text-secondary` | `#AAA398` / `#5E554A` | `#A1A1A6` / `#525252` | `#9FA2AA` / `#4E525B` | Artist names, body text (`>= 6.5:1` contrast) |
| `--text-muted` | `#8A847A` / `#6F665B` | `#85858B` / `#69696F` | `#828690` / `#656A75` | Timestamps, bitrate, counts (`>= 4.6:1` WCAG AA!) |
| `--accent` | `#A69B87` / `#7C715E` | `#C8A26A` / `#8C652D` | `#A69B87` / `#6E6452` | Active selection, waveform played bars, `nốt.` dot (user customizable via 6 presets + hex) |
| `--status-ok` | `#4CC38A` / `#15803D` | `#4CC38A` / `#15803D` | `#4CC38A` / `#15803D` | Connected LAN Host, Verified PCM |
| `--status-warn` | `#E0A545` / `#9A5B00` | `#E0A545` / `#9A5B00` | `#E0A545` / `#9A5B00` | Reconnecting, Fallback Shared (replaces unreadable `text-amber-400` on Light!) |
| `--status-error` | `#E55358` / `#C81E1E` | `#E55358` / `#C81E1E` | `#E55358` / `#C81E1E` | Missing file, Revoked, Offline error |

## 2. Typography Scale (Vietnamese + CJK Safe, Weights 400–600 Only)

- **Interface Primary:** `Be Vietnam Pro` / `Instrument Sans` / `Segoe UI` (clean Vietnamese diacritic rendering — zero clipped stacked accents like `ố`, `ệ`, `ữ`).
- **Editorial Display (Concept A Headlines Only):** `Newsreader` / `Georgia` fallback (never on buttons, labels, or tables).
- **Monospace Figures (`font-variant-numeric: tabular-nums`):** `JetBrains Mono` / `Cascadia Code` / `ui-monospace` for timestamps, durations, sample rates, bit depth, track counts.
- **Scale:**
  - `xs` (`12px / 16px`, weight `400`, tracking `0.01em`): Format chips, durations, counts.
  - `sm` (`13px / 19px`, weight `400`): Secondary artist/album meta, captions.
  - `base` (`14px / 21px`, weight `400–500`): Track titles, nav items, buttons, inputs.
  - `md` (`16px / 24px`, weight `500`): Card headers, section titles, lyrics active line.
  - `lg` (`20–22px / 28px`, weight `500–600`): Page headers, Standard Now Playing title.
  - `xl` (`28–34px / 1.15`, weight `500–600`, tracking `-0.02em`): Album/Artist detail title, Home display heading.
  - `display-bg` (`clamp(48px, 8vw, 112px)`): Protected `HomeEditorialTypography` (`YOUR MUSIC / YOUR WORLD`) only.
- **Prohibited:** `font-bold` (`700–900`) on standard chrome, uppercase wide-tracked labels (`tracking-[0.18em]`), italic emphasis, negative letter-spacing under `16px`.

## 3. Spacing, Radius (Shape Lock), Elevation & Iconography

- **4px Grid Scale:** `4, 8, 12, 16, 20, 24, 32, 40, 48, 64` (2px step allowed only inside micro waveform ticks).
- **Shape Lock (Nested Radius Rule: `inner = outer - padding`, min `4px`):**
  - `radius-xs = 6px`: Keycaps, format badges, inline micro tags.
  - `radius-sm = 10px`: Buttons, segmented tabs, inputs, dropdown triggers, track rows.
  - `radius-md = 14px`: Standard cards, popovers, artwork thumbnails (`>= 96px`).
  - `radius-lg = 20px`: Modals, sheets, drawers, Album hero cover (`>= 200px`).
  - `radius-pill = 9999px`: **Reserved strictly** for primary Play/Pause circular CTA, Floating MiniPlayer container, and Focus/Orbital vinyl discs.
- **Elevation:**
  - *Dark Mode:* Surface step + `1px` `--border-hairline` + optional `inset 0 1px 0 rgba(255,255,255,0.08)` top highlight on active/primary buttons (ZERO colored glow shadows!).
  - *Light Mode:* Hairline + soft neutral shadow (`0 1px 2px rgba(0,0,0,0.05)` small; `0 10px 28px rgba(0,0,0,0.08)` sheets/popovers).
- **Iconography:** Single set (`lucide-react`), uniform `16px` (compact/toolbar) or `18px` (nav/transport), `strokeWidth = 1.6`, always inherits `--text-secondary` or `--text-primary` (never rainbow icon colors, zero `Sparkles`).
- **Artwork Aspect Ratios:** `1:1` square (Albums, Tracks, Playlists, MiniPlayer, Vinyl Label) · `1:1` circle (Artist portrait, User avatar) · `16:10` or `1:1` (Editorial 7-card gallery preserves existing card proportions). When artwork is unavailable (`isFallback = true`), render clean matte sleeve + subtle `n.` monogram — NEVER blur a purple placeholder behind Now Playing text!

## 4. Core Component Specifications

| Component | Key Contract |
|---|---|
| **Buttons** | Primary (`36px` desktop / `44–48px` Android): high-contrast `--text-primary` fill with `--bg-deep` ink on Dark (or `--accent` for key CTAs); Secondary: `--bg-raised` + hairline; Quiet Icon: transparent → `--bg-raised` on hover. |
| **Sliders / Waveform** | Hybrid Static Waveform (`HybridWaveformSeekBar`): 96–128 normalized bars, played in `--accent`, unplayed in `rgba(text,0.22)`, hover preview cursor + keyboard `←`/`→` 5s scrub. Volume slider: clean neutral track + `--accent` fill, zero glow. |
| **Menus / Dropdowns / Popovers** | Solid/high-opacity surface (`--bg-surface` >=0.96), `radius-md (14px)`, `4px` inner padding with `10px` item radius, keyboard arrow + `Escape` focus restore. |
| **Sheets & Dialogs** | Desktop: centered modal (`max-w-[560px]`, `radius-lg`) or right slide-over Queue drawer (`360px`). Android: bottom sheet (`radius-lg` top corners, drag handle, `48dp` row actions). |
| **Toasts & Banners** | Non-occluding top-center (`top: 64px` in Now Playing, bottom-right above MiniPlayer on Library), `radius-sm`, clear Vietnamese cause + named retry action (`Liên kết lại`, `Thử lại`). |
| **Playback Controls** | 5-button symmetric core (`Shuffle`, `Prev`, `Play/Pause 44–56px`, `Next`, `Repeat`), `tabular-nums` timestamps, mode switch (`Tiêu chuẩn · Focus · Orbital`). |
| **Empty / Loading / Error / Focus States** | Unified `EmptyStateCard` (icon + 1 title + 1 plain sentence + 1 primary CTA); subtle static skeleton shimmer only on initial load (no `animate-pulse` on live dots); visible `2px` `--accent` focus-visible ring (`offset 2px`) on every interactive element. |
