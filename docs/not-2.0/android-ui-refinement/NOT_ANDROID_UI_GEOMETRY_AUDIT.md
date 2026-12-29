# NỐT Android — UI Geometry Audit (`AND-UI-01`, `AND-UI-04`, `AND-UI-05`, `AND-UI-06`)

- **Audit Date:** 2026-12-29
- **Baseline APK:** `M05-M06 Integrated` (`488c6c8`)
- **Refined APK:** `feature/not-android-ui-ux-refinement` (`1c2b6ef`)
- **Target Device Simulation:** Android Emulator `NOT_Phone_QA` (`1080×2400 @ 420dpi`, Android 15 API 35) + CDP `Emulation.setDeviceMetricsOverride` across 3 viewports (`360×640 @ 2.0x`, `400×871 @ 3.2x` Honor X9e Pro sim, `432×936 @ 2.5x`).
- **Source Data:** [`evidence/baseline-metrics.json`](./evidence/baseline-metrics.json) & [`evidence/after-metrics.json`](./evidence/after-metrics.json).

---

## 1. Shared Mobile Design Tokens (`mobile-tokens.css` & `mobile-tokens.ts`)

| Token Category | Token / Rule | Measured / Enforced Value | Target Issue |
| :--- | :--- | :--- | :--- |
| Spacing Grid | Base 4dp / 8dp scale | `4, 8, 12, 16, 20, 24, 32dp` | All |
| Safe Area | `safeAreaTop` / `safeAreaBottom` | `52px` / `24px` (Portrait), `0–28px` / `24px` (Landscape) | `AND-UI-01`, `05`, `06` |
| Touch Target | Transport / BackToTop / MiniPlayer buttons | `>= 44×44dp` (Primary Play/Pause `48–56dp`) | `AND-UI-06`, WCAG 2.2 |
| Waveform Hit Box | Now Playing / MiniPlayer | `56dp` (Now Playing), `44dp` (MiniPlayer hit box) | `AND-UI-02`, `AND-UI-06` |
| Radius Scale | Artwork / MiniPlayer / Pills | `10dp` (MiniPlayer art), `16dp` (Hero art), `9999px` (Controls/FAB) | Consistency |

---

## 2. Now Playing Portrait Geometry (`AND-UI-01`)

**Root Cause:** Flex container in `NowPlayingPage.tsx` used `justify-between` across full viewport height without centering/grouping the artwork and metadata-control stack, creating a `176–215dp` dead gap on tall phones (`400×871dp`, `432×936dp`).

| Viewport | Metric | Baseline (`488c6c8`) | Refined (`1c2b6ef`) | Delta | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `small_360x640` (`2.0x`) | Artwork (`w×h`, `bottom`) | `267×267` (`bottom=376`) | `254×254` (`bottom=345`) | `-13dp` | PASS |
| `small_360x640` (`2.0x`) | Title `top` / Art→Title Gap | `top=389` / `13dp` | `top=366` / `21dp` | `+8dp` (balanced) | PASS |
| `small_360x640` (`2.0x`) | Waveform (`w×h`) | `316×24dp` | `316×56dp` | `+32dp` | PASS |
| `small_360x640` (`2.0x`) | Play/Pause `bottom` vs Safe Bottom (`616dp`) | `573dp` | `584dp` | `32dp` clearance | PASS (0 overflow) |
| `honor_x9e_400x871` (`3.2x`) | Artwork (`w×h`, `bottom`) | `326×326` (`bottom=435`) | `318×318` (`bottom=493`) | Centered vertically | PASS |
| `honor_x9e_400x871` (`3.2x`) | Title `top` / Art→Title Gap | `top=611` / **`176dp`** | `top=513` / **`20dp`** | **`-156dp (-88.6%)`** | **PASS** |
| `honor_x9e_400x871` (`3.2x`) | Waveform (`w×h`) | `356×24dp` | `356×56dp` | `+32dp` | PASS |
| `honor_x9e_400x871` (`3.2x`) | Play/Pause / Prev | `56×56` / `48×48` | `56×56` / `48×48` | Preserved `>=48dp` | PASS |
| `large_432x936` (`2.5x`) | Artwork (`w×h`, `bottom`) | `353×353` (`bottom=461`) | `344×344` (`bottom=538`) | Centered vertically | PASS |
| `large_432x936` (`2.5x`) | Title `top` / Art→Title Gap | `top=676` / **`215dp`** | `top=559` / **`21dp`** | **`-194dp (-90.2%)`** | **PASS** |
| `large_432x936` (`2.5x`) | Waveform (`w×h`) | `388×24dp` | `388×56dp` | `+32dp` | PASS |

---

## 3. Focus Vinyl Audio Ring & Landscape Geometry (`AND-UI-04`)

- **Portrait (`412×915dp`):** `focusDiscAnchor` `828×828dp` (`x=-208, y=-210, bottom=618`, PO-locked size/position preserved); `focusArcSpectrum` covers full `412×915dp` canvas sharing exact disc center `(cx, cy)` and hugging `outerRimRadiusPx` across the entire visible 360° circumference.
- **Landscape (`915×412dp`):** `focusDiscAnchor` `610×610dp` (`x=-207, y=-99, bottom=511`); `focusArcSpectrum` covers full `915×412dp` canvas. Dynamic radial clearance (`+36px` / `+16px` in Landscape/Controls-Hidden per `6eae74f`) keeps the curved progress arc and thumb separated from the spectrum ring.

---

## 4. Scroll-to-Top Button (`AND-UI-05`)

| State (`412×915dp`, `vh=815`) | Baseline (`488c6c8`) | Refined (`1c2b6ef`) |
| :--- | :--- | :--- |
| At `scrollTop = 1060` (`~1.3× vh`) | `btnTop=2463, btnBottom=2503, inViewport=false` | `btnTop=650, btnBottom=698, inViewport=true` |
| At `scrollTop = 0` after click | N/A | `scrollTop=0, btnMountedAfterTop=false` |
| Landscape (`915×412dp`) | Not rotated in baseline | `48×48dp` (`top=264, bottom=312`), cleanly above MiniPlayer (`top=324`) |

---

## 5. MiniPlayer Geometry (`AND-UI-06`)

| Metric | Baseline Portrait (`412×915`) | Refined Portrait (`412×915`) | Refined Landscape (`915×412`) |
| :--- | :--- | :--- | :--- |
| Region (`w×h`) | `388×80dp` (`top=740, bottom=819`) | `388×110dp` (`top=710, bottom=819`) | `740×58dp` (`top=324, bottom=382`) |
| Artwork (`w×h`) | `38×38dp` | `42×42dp` | `38×38dp` |
| Prev / Play / Next | `36×36` / `40×40` / `36×36dp` | **`44×44` / `48×48` / `44×44dp`** | **`44×44` / `44×44` / `44×44dp`** |
| Waveform Hit Box | `363×16dp` | `363×44dp` (`min-h-[44px]`) | `258×44dp` |
| Bottom Nav (`w×h`) | `412×79dp` (`top=836, bottom=915`) | `412×79dp` (`top=836, bottom=915`) | Hidden (side rail) |

> **Design Tradeoff Note:** Enforcing `min-h-[44px]` on the MiniPlayer compact waveform hit target (per Codex Round 1 touch-target audit) increased the Portrait MiniPlayer container height from `80dp` to `110dp` (vs initial `68–80dp` target). `LibraryBackToTopButton` dynamically adapts via `ResizeObserver` on `[data-testid="mini-player-wrapper"]` (`6eae74f`), preventing any overlap.
