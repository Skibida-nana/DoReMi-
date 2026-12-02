# NỐT — Hướng dẫn Nhận diện Thương hiệu (Brand Guidelines)

## 1. Thông tin cốt lõi
- **Tên thương hiệu chính thức**: **NỐT**
- **Wordmark hiển thị**: `nốt.` (chữ thường, dấu chấm cuối màu Warm Stone `#A69B87`)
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
- **Biểu tượng ứng dụng**: Chữ **Ố** tiếng Việt kết hợp hình học đĩa than (vòng tròn `O` ngoài, rãnh đồng tâm tinh giản, lỗ tâm đĩa, dấu mũ `^` và dấu sắc `´`).
- **Tối ưu kích thước nhỏ (16–32 px)**: Sử dụng biến thể `icon-simplified-small.svg` lược bỏ rãnh mảnh để giữ độ nét trên Taskbar và System Tray Windows.
- **Wordmark `nốt.`**: Phông serif biên tập (`Cambria`, `Times New Roman`, `Georgia`, serif) với căn chỉnh quang học dấu `ố` và dấu chấm cuối.
- **Kích thước tối thiểu**: `16 × 16 px` (biểu tượng đơn giản hóa); `24 px` chiều cao (wordmark).

## 4. Danh sách tài sản & Đường dẫn
- **SVG Master**: `build/brand/*.svg` và `src/renderer/src/assets/brand/*.svg`
  - `icon-primary-light.svg`, `icon-dark.svg`, `icon-mono-dark.svg`, `icon-mono-light.svg`
  - `icon-simplified-small.svg`, `symbol-transparent.svg`, `tray-icon.svg`
  - `wordmark-light.svg`, `wordmark-dark.svg`, `lockup-horizontal-light.svg`, `lockup-horizontal-dark.svg`, `lockup-stacked-light.svg`, `lockup-stacked-dark.svg`
  - Tài sản chuẩn bị nền tảng tương lai (không triển khai app): `future-mobile-master.svg`, `future-android-adaptive-fg.svg`, `future-android-adaptive-bg.svg`
- **Raster PNG (16, 20, 24, 32, 48, 64, 96, 128, 256, 512, 1024 px)**: `build/brand/raster/icon-*.png`, `icon-dark-*.png`, `tray-*.png`
- **Windows Multi-Res ICO**: `build/icon.ico` (8 độ phân giải: 16..256 px), `build/tray.ico` (5 độ phân giải: 16..48 px)
- **Component React**: [NotBrandMark.tsx](../../src/renderer/src/assets/brand/NotBrandMark.tsx)
- **Preview trực quan**: `qa/logs/phase710-final-ux-rc2/brand-preview.png`

## 5. Bản quyền & Phông chữ
- SVG master và raster PNG được tạo nội bộ từ script `scripts/generate-brand-assets.mjs` & `scripts/rasterize-brand-assets.cjs`, không phụ thuộc thư viện ngoài.
- Phông UI `@fontsource/poppins` (SIL Open Font License 1.1) được đóng gói cục bộ; wordmark dùng serif hệ thống Windows (`Cambria` / `Georgia` fallback).
