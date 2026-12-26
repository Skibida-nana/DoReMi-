# NỐT 2.0 M02 — Cross-Platform Interaction & Motion Contract (M02-U05)

## 1. Platform Input & Ergonomics Contract

| Interaction | Windows Desktop (Tauri 2) | Android Phone (Kotlin + WebView) |
|---|---|---|
| **Hover & Pointer** | Quiet surface step (`--bg-raised`) + border brighten in `140ms`; **no `hover:scale` on cards or buttons**; tooltips after `400ms` delay showing shortcut keycap. | No sticky hover states (`@media (hover: hover)` gate); crisp press feedback (`scale(0.97)` in `120ms`). |
| **Touch Targets** | `>= 32–36px` toolbar controls, `44px` primary Play button, `56px` track rows. | **Strict `>= 48dp` (`48px`) minimum** on every nav tab, mode switch, transport button, Quick EQ trigger, Queue toolbar action, and track menu button. |
| **Back Navigation** | Top header `← / →` history buttons + `Alt+Left` / `Alt+Right` + mouse Back button; `Escape` closes top modal/popover/drawer then exits Now Playing. | Android system Back gesture pops: Modal/Sheet → Now Playing → Detail page → Library/Home; never traps user inside Now Playing or Settings. |
| **Mode Switching & Gestures** | Segmented control (`Tiêu chuẩn · Focus · Orbital`) + keyboard `1` / `2` / `3`; smooth `300ms` crossfade/transform. | Tap segmented mode pill (`44–48dp`) OR horizontal swipe on Now Playing stage; **Swipe Down on Now Playing header/handle collapses to MiniPlayer**. |
| **Contextual Playback Options** | Right-click track row OR `...` menu (`Phát ngay`, `Phát kế tiếp`, `Thêm vào hàng đợi`, `Thêm vào playlist`, `Chi tiết & Lời bài hát`, `Phân tích phổ`, `Loại khỏi thư viện`). | Long-press track row OR `48dp` `...` button opens bottom sheet with identical contextual actions. |
| **Keyboard & Media Shortcuts** | `Space` Play/Pause (SINGLE registered listener — fixes duplicate bug in `App.tsx`!) · `Ctrl+K` / `Ctrl+F` Search · `Ctrl+←/→` Prev/Next · `←/→` Seek ±5s · `↑/↓` Volume ±5% · `M` Mute · `L` Lyrics · `Q` Queue · `1/2/3` Modes · Global OS Media Keys via `tauri-plugin-global-shortcut`. | Hardware volume keys + Bluetooth AVRCP / Media3 lock-screen notification controls (`Play/Pause`, `Next`, `Prev`, `Seek`). |
| **Focus & Accessibility** | Full `Tab` / `Shift+Tab` traversal, `:focus-visible` `2px` `--accent` ring, modal focus trap + restore to trigger on close (`ALC` baseline preserved). | Screen-reader `aria-label` on all icon buttons; WCAG AA `>= 4.5:1` contrast verified across Dark & Light Mode including Now Playing Light top scrim. |

## 2. State Feedback Contracts (Connect, Offline, Unavailable Track)

| Scenario | Required UI Feedback (Zero Fake States) |
|---|---|
| **Connecting / Pairing** | Explicit `Đang xác thực chứng chỉ SPKI...` progress state → `Đã kết nối LAN` (never shows `Connected` before authenticated capabilities/summary succeeds). |
| **Silent Reconnect** | Quiet non-blocking top bar pill `Đang kết nối lại máy chủ...`; disappears automatically on success; switches to `Máy chủ ngoại tuyến` + `Thử lại` button on timeout (`1s` LAN probe). |
| **Revoked / Invalid Credential** | Clear error banner `Quyền truy cập máy chủ đã bị thu hồi` + primary CTA `Ghép nối lại`; clears stale connected badge immediately. |
| **Track Unavailable (Local Missing or Host Offline)** | Local missing: non-occluding top toast `Không tìm thấy file gốc của "<Tên bài>"` + `Liên kết lại` + `Bỏ qua`. Host offline: remote rows visibly dimmed (`opacity: 0.55`) with quiet badge `Ngoại tuyến`, while local tracks remain 100% playable without deleting remote playlist items. |
| **Theme Transition** | Instant token swap (`<= 180ms` color/background transition) synchronized with `SystemAppearanceService` (`Dark` / `Light` / `System`); `getEffectiveThemeMode()` is the SINGLE source of truth across all pages & overlays. |

## 3. Motion & Performance Discipline (Laptop U-Series 8GB RAM + Mobile Battery)

- **Single Easing Curve:** `cubic-bezier(0.22, 1, 0.36, 1)` across all UI transitions.
- **Durations:** Micro feedback `120–160ms` · Popovers/menus `180–220ms` · Page/sheet/mode transitions `280–360ms`.
- **GPU-Only Properties:** Animate ONLY `transform`, `opacity`, `background-color`, `border-color`, `color`. **Strictly forbidden:** `transition-all`, animating `width`, `height`, `top`, `left`, `margin`, `padding`, or large dynamic `filter: blur()`.
- **No Framework Bloat:** Zero external animation libraries (no Framer Motion / GSAP); pure CSS transitions + existing Web Animations API (`VinylTurntable`) + bounded Canvas 2D (`NveSpectrumCanvas`).
- **Power & Visibility Gating:**
  - Spectrum/Orbital canvas & Rust telemetry Channel (`tauri::ipc::Channel`) **throttle to `0 Hz` (stop)** automatically when window is minimized, hidden to tray, paused, or `telemetryEnabled = false`.
  - **Reduced Motion (`prefers-reduced-motion: reduce` or NỐT Lite/Reduced setting):** Disables entrance slides, freezes vinyl platter spin cleanly, disables ambient backdrop transitions, switches immediately to final state without lag.
