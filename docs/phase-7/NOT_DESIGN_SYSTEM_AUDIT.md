# NOT_DESIGN_SYSTEM_AUDIT.md — Kiểm toán Hệ thống Thiết kế NỐT

> **Ngày**: 2026-12-03 · **Phạm vi**: `src/renderer/src/styles/index.css`, `src/renderer/src/utils/theme-presets.ts`, `src/renderer/src/app/App.tsx`, các component dùng chung trong `src/renderer/src/components/`.

---

## 1. Kiến trúc Token hiện có (Đánh giá thực trạng)

### Điểm đã làm tốt
- **CSS Variables hai chế độ Dark / Light** (`styles/index.css` dòng 5–102): Đã có đầy đủ `--bg-base`, `--bg-deep`, `--bg-elevated`, `--surface-glass*`, `--border-*`, `--text-primary/secondary/muted`, `--panel-shadow`, `--pill-shadow`, và bộ token riêng `--np-*` cho Now Playing.
- **Brand Tokens** (`styles/index.css` dòng 44–47): Đã khai báo `--brand-vinyl-black: #252523`, `--brand-warm-ivory: #EAE4D8`, `--brand-warm-stone: #A69B87`, `--brand-paper-white: #F7F5F0`.
- **Quality Presets** (`data-quality='balanced'|'high'|'power-saver'`): Điều khiển `backdrop-filter` theo phần cứng (tắt blur hoàn toàn ở `power-saver`), rất tốt cho laptop 8 GB RAM / iGPU.
- **Accent Engine** (`theme-presets.ts`): Đã có `resolveUserAccentPalette()` tự tính `lightSafeHex` và `onAccentText` (`#FFFFFF` hoặc `#0F1117`) theo độ sáng tương đối WCAG.
- **Font Stack Unicode offline** (`--font-display`, `--font-sans`, `--font-lyrics`, `--font-mono`): Dùng `Segoe UI Variable` + CJK fallback chuẩn, không phụ thuộc Internet.

---

## 2. Lỗ hổng & Bất nhất trong Design System

| Mã | Nhóm vấn đề | Mô tả chi tiết & Bằng chứng mã nguồn | Mức độ |
|---|---|---|---|
| **DS-01** | **Native `<select>` phá vỡ hệ thống** | 17 thẻ `<select>` rải rác ở 9 file (`LibraryPage.tsx`, `ServerPage.tsx`, `PlaylistDetailPage.tsx`, `ParametricEqPanel.tsx`, v.v.). Dù `index.css` đã đặt `color-scheme` và `background-color` cho `<option>`, popup OS trên Windows vẫn dùng highlight xanh dương mặc định và không nhận bo góc/glass/accent. Cần 1 component `<SelectMenu />` dùng chung dựa trên `OverlayPortal`. | **P1** |
| **DS-02** | **Độ đục Mini Player & Lớp nổi quá thấp** | `--surface-glass-strong` dùng công thức `min(0.96, calc(var(--glass-opacity) * 0.65 + 0.42))`. Khi `--glass-opacity = 0.30` (preset `frosted` mặc định), độ đục chỉ là `0.615`, làm chữ danh sách bên dưới xuyên qua Mini Player (`05-library-frosted.png`). Cần tách token riêng `--surface-floating-player` (`>= 0.86` ở Dark, `>= 0.90` ở Light) hoặc thêm scrim đáy. | **P0** |
| **DS-03** | **Tương phản Light Mode trên nền ảnh/gradient** | `effectiveBgOverlay` mặc định `0.20` (`App.tsx` dòng 353) không đủ che ảnh nền tối/rực ở Light Mode (`09-home-custom-bg-light.png`), khiến `--text-muted` (`#5F6980`) mất khả năng đọc. | **P1** |
| **DS-04** | **Inline gradient ghi đè token** | `HomePage.tsx` dòng 730–731 hardcode `rgba(255,255,255,0.88)` / `rgba(20,23,30,0.86)` cho thẻ Featured Mix, làm lệch hẳn độ trong suốt so với các thẻ `lp-glass-panel` khác. | **P1** |
| **DS-05** | **Chưa chuẩn hóa Elevation & Radius Scale** | `rounded-[22px]`, `rounded-[24px]`, `rounded-[26px]`, `rounded-[28px]`, `rounded-2xl` (16px) dùng xen kẽ tùy hứng trong `HomePage.tsx` và các trang khác. Cần khóa **Shape Scale** thống nhất (ví dụ: `radius-sm: 10px`, `radius-md: 16px`, `radius-lg: 22px`, `radius-pill: 9999px`). | **P2** |
| **DS-06** | **Hardcoded Hex & Tailwind Utility Colors** | `DesktopMiniPlayerApp.tsx` hardcode `#FFFFFF` trên accent; `TopHeader.tsx` dùng `text-emerald-400`/`text-sky-400`; `VinylStoryboardPage.tsx` hardcode màu tối. | **P2** |
| **DS-07** | **Focus Ring & Keyboard Visibility** | `index.css` dòng 176 dùng `outline: 2px solid rgba(var(--user-accent-rgb), 0.78)`. Cần đảm bảo ở Light Mode dùng `--user-accent` (`lightSafeHex`) và không bị `overflow-hidden` hay Mini Player che khuất (`scroll-padding-bottom`). | **P1** |

---

## 3. Khuyến nghị tái sử dụng (Không tạo hệ thống song song)

- **Giữ nguyên** `styles/index.css` làm nguồn chân lý token, mở rộng thêm token `--surface-floating-bar`, `--status-success`, `--status-info`, `--status-warning`, `--status-danger` và chuẩn hóa `--radius-card` / `--radius-panel`.
- **Xây dựng đúng 2 primitive còn thiếu** trên nền `OverlayLayer.tsx` hiện có:
  1. `CustomSelect` (thay thế dần 17 `<select>` gốc, hỗ trợ bàn phím `ArrowUp/Down`, `Enter`, `Esc`, tìm nhanh, theo đúng theme & accent).
  2. `ConfirmDialog` / `ModalShell` thống nhất (chuẩn hóa padding, backdrop scrim, nút Confirm/Cancel, focus trap & focus restore).
