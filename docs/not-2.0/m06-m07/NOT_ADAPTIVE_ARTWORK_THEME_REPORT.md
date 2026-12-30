# NOT_ADAPTIVE_ARTWORK_THEME_REPORT (UX-10)

- **Nguyên nhân gốc:** `extractAdaptiveArtworkThemeFromRgbaPixels` đánh dấu `isMonochrome` quá hẹp (`monochromeFraction >= 0.78 || meanPixelSaturation < 0.095`). Ảnh bìa đen trắng/xám bị nhiễu nén JPEG hoặc có viền 4% bị đẩy vào bucket có sắc độ và khuếch đại saturation (`clamp(s, 0.34, 0.72)`), tạo ra tông xanh lá giả. Khi lỗi decode/CORS, fallback rơi về tím/xanh mặc định.
- **Khắc phục (Windows & Android):**
  - Loại bỏ 4% viền ngoài khi lấy mẫu pixel.
  - Dùng RGB channel spread (`chroma = (max - min) / 255`) kết hợp HSL saturation: ảnh có >= 85% pixel `chroma < 0.09`, hoặc `meanChroma < 0.065`, hoặc tổng trọng số pixel có màu < 8% được phân loại monochrome (`darkToneS = 0`, `lightToneS = 0`, `midToneS = 0`, accent trung tính).
  - Bổ sung `NEUTRAL_ADAPTIVE_FALLBACK_PALETTE` cho trường hợp thiếu ảnh bìa trong chế độ Adaptive.
  - Bổ sung `Access-Control-Allow-Origin` trên endpoint artwork `200`/`304` của `not-connect/src/server.rs` để WebView canvas Android không bị taint.
- **Kiểm thử:** `22/22` Windows + `20/20` Android (`tests/adaptive-artwork-theme-ux10.test.ts`: B&W, nhiễu JPEG, watermark xanh 3%, viền 4%, đỏ, xanh dương, vàng, pastel, đa sắc, thiếu ảnh, race guard) PASS.
