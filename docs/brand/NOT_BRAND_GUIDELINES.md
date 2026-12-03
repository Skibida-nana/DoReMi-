# NỐT — Hướng dẫn Nhận diện Thương hiệu (Brand Guidelines)

> **03/12/2026** · **Concept 03 — Editorial Signature (`nốt.`)** đã được duyệt. Windows dùng bộ vector/raster cùng monogram `n.`. Chế độ accent động đổi màu dấu chấm trên raster chuẩn, còn chế độ mặc định giữ Warm Stone. [Báo cáo audit](../phase-7/NOT_FINAL_TECHNICAL_AUDIT.md)

## 1. Thông tin cốt lõi
- **Tên thương hiệu chính thức**: **NỐT**
- **Wordmark hiển thị**: `nốt.` (chữ thường, custom geometric/editorial letterforms, dấu chấm cuối màu Warm Stone `#A69B87`)
- **Monogram / App Icon**: `n.` (chữ `n` thường + dấu chấm Warm Stone `#A69B87` trên nền Obsidian `#17191D` hoặc Paper `#F4F4F2`)
- **Tên thương hiệu trước đây**: DoReMi / Lossless Player
- **Tagline tiếng Việt**: *Chạm vào từng nốt nhạc.*
- **Tagline tiếng Anh**: *Every note matters.*
- **Bí danh ASCII kỹ thuật (chỉ tham khảo)**: `not-music` (không dùng để đổi mã định danh kỹ thuật hiện có)

## 2. Bảng màu thương hiệu (Brand Palette)
| Token | Mã Hex | Vai trò |
|---|---|---|
| Vinyl Black | `#252523` | Màu nền tối / nét biểu tượng chính trên nền sáng |
| Warm Ivory | `#EAE4D8` | Màu nền biểu tượng chính (Light Icon) / nét trên nền tối |
| Warm Stone | `#A69B87` | Điểm nhấn phụ, rãnh đĩa than, dấu chấm wordmark `nốt.` |
| Paper White | `#F7F5F0` | Nền giấy ấm cho tài liệu & chế độ sáng |

> **Lưu ý**: Bảng màu thương hiệu dùng cho nhận diện NỐT; không ép toàn bộ giao diện thành màu be/đơn sắc, giữ nguyên Dark/Light theme, màu nhấn người dùng chọn và màu động theo ảnh bìa.

## 3. Hình học biểu tượng & Wordmark
- **Biểu tượng ứng dụng**: Chữ `n` và chấm Warm Stone trên tile bo góc.
- **Tối ưu kích thước nhỏ (16–32 px)**: `icon-simplified-small.svg` tăng bề dày glyph và kích thước chấm cho Taskbar và System Tray Windows.
- **Wordmark `nốt.`**: Các nét đã outline trong master SVG và component React, gồm dấu `ố` và dấu chấm cuối.
- **Kích thước tối thiểu**: `16 × 16 px` (biểu tượng đơn giản hóa); `24 px` chiều cao (wordmark).

## 4. Danh sách tài sản & Đường dẫn
- **SVG Master**: `build/brand/*.svg` và `src/renderer/src/assets/brand/*.svg`
  - `icon-primary-light.svg`, `icon-dark.svg`, `icon-mono-dark.svg`, `icon-mono-light.svg`
  - `icon-simplified-small.svg`, `symbol-transparent.svg`, `tray-icon.svg`
  - `wordmark-light.svg`, `wordmark-dark.svg`, `lockup-horizontal-light.svg`, `lockup-horizontal-dark.svg`, `lockup-stacked-light.svg`, `lockup-stacked-dark.svg`
  - Tài sản chuẩn bị nền tảng tương lai (không triển khai app): `future-mobile-master.svg`, `future-android-adaptive-fg.svg`, `future-android-adaptive-bg.svg`
- **Raster PNG (16, 20, 24, 32, 40, 48, 64, 96, 128, 256, 512, 1024 px)**: `build/brand/raster/icon-*.png`, `icon-light-*.png`, `tray-*.png`
- **Windows Multi-Res ICO**: `build/icon.ico` (9 độ phân giải: 16..256 px), `build/tray.ico` (5 độ phân giải: 16..48 px)
- **Component React**: [NotBrandMark.tsx](../../src/renderer/src/assets/brand/NotBrandMark.tsx)
- **Preview trực quan**: `qa/logs/phase710-final-ux-rc2/brand-preview.png`

## 5. Bản quyền & Phông chữ
- SVG master và raster PNG được tạo nội bộ từ `scripts/generate-editorial-signature-brand.mjs` và `scripts/rasterize-brand-assets.cjs`.
- Phông UI `@fontsource/poppins` (SIL Open Font License 1.1) được đóng gói cục bộ. Wordmark dùng vector đã outline.
