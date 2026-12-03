# NỐT — IMMERSIVE EDITORIAL DESIGN SYSTEM (`MASTER.md`)

> **Version**: `2.0` (Revised — `DESIGN_REVISION_REVIEW_READY`)  
> **Updated Design Philosophy**: **IMMERSIVE EDITORIAL × ADAPTIVE GLASS × EDITORIAL SIGNATURE**  
> **Approved Visual Direction**: `C — IMMERSIVE EDITORIAL` (kết hợp Adaptive Glass & Analog UI hiện hữu)  
> **Approved Brand Direction**: `Concept 03 — EDITORIAL SIGNATURE` (`nốt.`)  
> **Product Philosophy**: *Less interface. More music.* · *Simple outside. Intelligent inside.*  
> **Platform**: Windows Desktop First (`960×600`, `1366×768`, `1920×1080`, DPI `100%–200%`) · Future-ready token architecture for Android/TV/Auto.

---

## 1. Unified Experience Architecture — One Continuous Music Space

| Level | Applied Surfaces | Visual & Interaction Character |
|---|---|---|
| **Level 1 — Immersive** | `NowPlayingPage` (Dual-Tone Living Album Sleeve), `FocusMinimalLyrics` + `VinylTurntable` (Protected) | Artwork-first composition, subtle dual-tone/ambient lighting, expressive title hierarchy, restrained controls, zero chrome clutter. |
| **Level 2 — Editorial** | `HomePage`, `PlaylistsPage` (Protected 7-card Gallery + `YOUR MUSIC YOUR WORLD`), `AlbumDetailPage`, `ArtistDetailPage`, `MixDetailPage` | Giant Typography, generous negative space, rhythmic editorial composition, protected Coverflow & 7-card gallery. |
| **Level 3 — Functional** | `LibraryPage`, `SearchPage`, `ServerPage` (Connect), `AudioLabPage`, `SettingsPage`, `ProfilePage`, `StatisticsPage`, Modals/Drawers | High legibility (`>= 4.5:1`), clear progressive disclosure, virtualized lists, unified `CustomSelect` & `EmptyStateCard`. |

---

## 2. Color Architecture (5 Strict Layers)

### 2.1 Brand Colors (Identity Only — Never Overrides User Theme/Accent)
- `--brand-obsidian`: `#17191D`
- `--brand-paper`: `#F4F4F2`
- `--brand-warm-ivory`: `#EAE4D8`
- `--brand-warm-stone`: `#A69B87` *(Signature Dot `.` in `nốt.` & `n.`)*

### 2.2 Theme Surfaces & Text (WCAG 2.2 AA `>= 4.5:1`)
| Token | Dark Mode | Light Mode | Purpose |
|---|---|---|---|
| `--bg-deep` | `#121418` | `#EAEBE8` | App shell outer canvas |
| `--bg-base` | `#17191D` | `#F4F4F2` | Primary reading & browsing canvas |
| `--bg-surface` | `#22252A` | `#FFFFFF` | Cards, panels, track list containers |
| `--bg-elevated` | `#2C3038` | `#E7E8E5` | Popovers, active pills, elevated controls |
| `--border-subtle` | `rgba(255, 255, 255, 0.08)` | `rgba(23, 25, 29, 0.08)` | Hairline dividers |
| `--border-glass` | `rgba(255, 255, 255, 0.13)` | `rgba(23, 25, 29, 0.12)` | Floating glass borders |
| `--text-primary` | `#F4F4F2` | `#17191D` | Titles, active track, primary labels |
| `--text-secondary` | `#A8ADB5` | `#4A4F57` | Artist, album, secondary copy |
| `--text-muted` | `#7E8490` | `#565C66` | Metadata, timestamps (`>= 4.5:1` on both themes) |

### 2.3 User Accent (One Accent Locked)
- Controlled by `resolveUserAccentPalette()` (`--user-accent`, `--user-accent-rgb`, `--user-accent-on`).
- Used strictly for primary CTA, active navigation indicator, progress fill, and `:focus-visible` ring.

### 2.4 Artwork Atmosphere
- `--ambient-rgb`: Extracted from current album artwork (bounded cache, zero audio-path contention), applied as subtle radial glow behind Home Continue/Hero and Now Playing.

### 2.5 Semantic Status (Replacing Hardcoded Tailwind Colors)
- `--status-success`: `#34D399` (Dark) / `#059669` (Light)
- `--status-info`: `#38BDF8` (Dark) / `#0284C7` (Light)
- `--status-warning`: `#FBBF24` (Dark) / `#D97706` (Light)
- `--status-danger`: `#F87171` (Dark) / `#DC2626` (Light)

---

## 3. Adaptive Glass & 7-Layer Display Architecture (Protected Personalization)

NỐT **không** thay thế Glass UI bằng các bề mặt matte đục toàn ứng dụng. Mọi màn hình (kể cả Home, Library, Now Playing, Focus Vinyl, Settings, Mini Player, Overlays) đều vận hành trên kiến trúc 7 lớp:
1. **Layer 01 — Theme Foundation**: Dark (`#17191D`) / Light (`#F4F4F2`) hoặc theo Windows System Theme (`themeFollowSystem`).
2. **Layer 02 — Background Mode / Image**: `dynamic` / `custom` (ảnh cá nhân với `cover`/`contain`/`center`) / `default` / `solid` / `gradient`.
3. **Layer 03 — Background Dimming (`backgroundOverlayOpacity`)**: `0.00–0.85` (mặc định `0.20`), điều chỉnh trực tiếp lớp phủ nền theo lựa chọn người dùng (không ép opaque che mất ảnh nền).
4. **Layer 04 — User Blur & Glass Material (`backgroundBlurPx` & `surfaceOpacity`)**:
   - `surfaceOpacity`: `0.08–0.98` (mặc định `0.30`) qua `--glass-opacity`.
   - `backgroundBlurPx`: `0–40 px` (mặc định `12 px`), tắt sạch khi `data-quality="power-saver"`.
   - 4 Preset: `crystal` (`0.14 / 4px / 0.10`), `frosted` (`0.30 / 12px / 0.20`), `ambient` (`0.45 / 22px / 0.26`), `solid` (`0.94 / 0px / 0.45`).
5. **Layer 05 — Contextual Artwork Atmosphere**: Ánh sáng môi trường từ ảnh bìa (`--ambient-rgb`) bổ trợ cho nền, **không** ghi đè ảnh nền tùy chỉnh của người dùng.
6. **Layer 06 — Page Composition**: Bố cục 3 cấp độ (Immersive / Editorial / Functional) tôn trọng negative space và bảo vệ 100% Playlist Gallery + Focus Vinyl (`Vinyl + Tonearm + Radial Lyrics`).
7. **Layer 07 — Interactive Controls & Localized Contrast Safety**:
   - **Mini Player (`NOT-UX-01`)**: Dùng `--surface-floating-player` kết hợp bottom scrim cục bộ để chặn text bleed mà vẫn giữ cảm giác kính mờ theo `--glass-opacity`.
   - **Light Mode Custom BG (`NOT-UX-03`)**: Dùng localized text-scrim & `--text-muted: #565C66` bảo vệ chữ đạt `>= 4.5:1` mà không xóa ảnh nền.
   - **Popovers / `CustomSelect` (`NOT-UX-05`)**: Dùng `--surface-popover` (`backdrop-filter` + viền `--border-glass`).

---

## 3B. Existing Personalization Inventory (Verified from Source)

| Preference Key | Storage & Type | Default | Allowed Range / Values | Unit | UI Control | Apply Timing |
|---|---|---|---|---|---|---|
| `themeMode` | `PersonalizationPreferences` (`ui-store.ts`) | `'dark'` | `'dark' \| 'light'` | enum | `ProfilePage` / `SettingsPage` | Immediate |
| `themeFollowSystem` | `PersonalizationPreferences` | `false` | `boolean` | flag | `ProfilePage` / `SettingsPage` | Immediate |
| `accentPresetId` | `PersonalizationPreferences` | `'violet'` | `'violet' \| ...` (6 presets) | id | `ProfilePage` | Immediate |
| `customAccentHex` | `PersonalizationPreferences` | `null` | `null \| #RRGGBB` | hex | `ProfilePage` color picker | Immediate |
| `brandColorMode` | `PersonalizationPreferences` | `'app-accent'` | `'system' \| 'app-accent' \| 'default'` | enum | `ProfilePage` / `SettingsPage` | Immediate (IPC) |
| `homeBackgroundMode` | `PersonalizationPreferences` | `'dynamic'` | `'dynamic' \| 'custom' \| 'default' \| 'solid' \| 'gradient'` | enum | `ProfilePage` | Immediate |
| `customBackgroundUrl` | `PersonalizationPreferences` | `null` | `null \| lossless-media://...` | URL | `ProfilePage` file picker | Immediate |
| `backgroundFit` | `PersonalizationPreferences` | `'cover'` | `'cover' \| 'contain' \| 'center'` | enum | `ProfilePage` | Immediate |
| `appearancePreset` | `PersonalizationPreferences` | `'frosted'` | `'crystal' \| 'frosted' \| 'ambient' \| 'solid' \| 'custom'` | enum | `ProfilePage` preset cards | Immediate |
| `surfaceOpacity` | `PersonalizationPreferences` | `0.30` | `0.08 .. 0.98` | alpha | `ProfilePage` slider | Immediate (120ms debounce IPC) |
| `backgroundBlurPx` | `PersonalizationPreferences` | `12` | `0 .. 40` | `px` | `ProfilePage` slider | Immediate (120ms debounce IPC) |
| `backgroundOverlayOpacity` | `PersonalizationPreferences` | `0.20` | `0.00 .. 0.85` | alpha | `ProfilePage` slider | Immediate (120ms debounce IPC) |
| `dynamicAlbumColors` | `PersonalizationPreferences` | `true` | `boolean` | flag | `ProfilePage` / `SettingsPage` | Immediate |
| `vinylAnimation` | `PersonalizationPreferences` | `true` | `boolean` | flag | `SettingsPage` | Immediate |
| `reducedMotion` | `PersonalizationPreferences` | `false` | `boolean` | flag | `SettingsPage` | Immediate |
| `backgroundEffects` | `PersonalizationPreferences` | `true` | `boolean` | flag | `SettingsPage` | Immediate |
| `uiQualityPreset` | `PersonalizationPreferences` | `'balanced'` | `'high' \| 'balanced' \| 'power-saver'` | enum | `ProfilePage` / `SettingsPage` | Immediate |
| `editorialTypography` | `PersonalizationPreferences` | `YOUR MUSIC / YOUR WORLD` | `enabled, topText, bottomText, selectedFontId, fontSizeScale (0.75–1.25), opacity (0.08–0.32)` | object | `PlaylistsPage` / `ProfilePage` | Immediate |
| `miniPlayer` | `PersonalizationPreferences` | `{ mode: 'standard', ... }` | `MiniPlayerPreferences` | object | `SettingsPage` | Immediate |

---

## 4. Typography & Shape Lock

### 4.1 Typography (Offline Windows Stack + Custom Font Compatible)
- `--font-display`: `'Segoe UI Variable Display', 'Segoe UI Variable', 'Segoe UI', ...`
- `--font-sans`: `'Segoe UI Variable Text', 'Segoe UI Variable', 'Segoe UI', ...`
- `--font-mono`: `'Cascadia Mono', 'Cascadia Code', Consolas, monospace` (`tabular-nums` on all durations, bitrates, sample rates, counts).
- **Scale**: Display XL `56–72px` · Display `40–48px` · Page Title `28–34px` · Section Title `20–22px` · Track Title `14–15px` · Body `14px` · Metadata `12–13px`.

### 4.2 Spacing (4px Base) & Shape Lock
- **Spacing**: `4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 px`.
- **Shape Lock** (zero arbitrary `22/24/26/28px` mixing):
  - `--radius-xs: 6px` (codec badges, status chips)
  - `--radius-sm: 10px` (inputs, buttons, `CustomSelect`, track rows)
  - `--radius-md: 14px` (album cards, mix cards, popovers, context menus)
  - `--radius-lg: 20px` (hero containers, drawers, modals)
  - `--radius-pill: 9999px` (Mini Player bar, circular play/pause, pill tabs)
  - *Protected Exemption*: `EditorialPlaylistGallery` 7 cards & `VinylTurntable` retain their exact protected geometry.

---

## 5. Motion, Accessibility & 14-State Matrix

- **Motion Timing**: Press `80ms` · Hover `120ms` · Toggle `160ms` · Dropdown `150ms` · Drawer `220ms` · Page `220ms` · Artwork `320ms` · Ambient `500ms`.
- **Accessibility (`WCAG 2.2 AA`)**:
  - `:focus-visible`: `2px solid var(--user-accent)` with `2px` offset.
  - `scroll-padding-bottom: 112px` on `<main>` (`NOT-UX-01`, `NOT-UX-06`) so keyboard focus is never obscured by Mini Player.
  - `Sidebar`: `overflow-y-auto` + compact density below `680px` height (`NOT-UX-02`) so Settings is always visible at `960×600`.
  - All 14 states covered: Default, Hover, Pressed, Focus, Selected, Disabled, Loading, Empty (`EmptyStateCard`), Error, Offline, Permission Denied, Buffering, Success, Reduced Motion.

---

## 6. RC5 Backlog Disposition (`NOT-UX-01..12`)

| ID | Issue | Architectural Fix in Design System |
|---|---|---|
| `NOT-UX-01` (P0) | Mini Player overlaps & bleeds text | `--surface-floating-player` (`0.90`/`0.94`) + `pb-28` & `scroll-padding-bottom: 112px` on `<main>` |
| `NOT-UX-02` (P0) | Sidebar cuts Settings at `960×600` | Scrollable `<nav>` + compact vertical rhythm at `max-height: 680px` |
| `NOT-UX-03` (P1) | Light Mode custom BG contrast loss | `--scrim-light-safe` (`>= 0.72` floor) + darkened `--text-muted: #565C66` |
| `NOT-UX-04` (P1) | Home Featured Mix hardcoded gradient | Unified `lp-glass-panel` + subtle `rgba(var(--user-accent-rgb), 0.12)` tint |
| `NOT-UX-05` (P1) | 17 native `<select>` OS highlight | Shared `CustomSelect` on `OverlayPortal` with keyboard nav & `--user-accent` |
| `NOT-UX-06` (P1) | Focus ring & Focus Not Obscured | `--user-accent` focus ring + `scroll-padding-bottom` |
| `NOT-UX-07` (P1) | Brand `nốt.` & SVG Audit | Outlined-path `nốt.` & `n.` masters (`98–100/100` on `svg_audit.py`) |
| `NOT-UX-08` (P2) | Library header density | Single-row primary bar + contextual filter popover |
| `NOT-UX-09` (P2) | Connect (`ServerPage`) complexity | Task-first tabs (**Nghe từ máy khác** / **Chia sẻ nhạc**) + collapsible **Nâng cao** |
| `NOT-UX-10` (P2) | `NỐT Mini` contrast & Shape Lock | `onAccentText` from `theme-presets.ts` + unified radius tokens |
| `NOT-UX-11` (P3) | Empty/Loading/Error inconsistency | Unified `EmptyStateCard` & skeleton rhythm |
| `NOT-UX-12` (P3) | Hardcoded hex in Storyboard/Profile | Replaced with semantic CSS variables |
