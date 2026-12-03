# NOT_BRAND_DIRECTION.md — Định hướng Nhận diện Thương hiệu NỐT (`nốt.`)

> **Ngày**: 2026-12-03 · **Trạng thái**: `CONCEPT_EXPLORATION · OWNER_APPROVAL_REQUIRED`  
> **Đối chiếu tài sản hiện có**: [`docs/brand/NOT_BRAND_GUIDELINES.md`](../brand/NOT_BRAND_GUIDELINES.md) & ảnh preview RC5 [`qa/logs/phase710-adaptive-brand-personalization-rc5/brand-preview.png`](../../qa/logs/phase710-adaptive-brand-personalization-rc5/brand-preview.png).

---

## 1. Khoảng cách giữa Định hướng Chủ dự án & Bản RC5 hiện tại

Qua kiểm tra trực quan `brand-preview.png` và kiểm toán bằng `svg_audit.py` (Logo Design Skill):

| Tiêu chí | Yêu cầu định hướng Stage 01 | Hiện trạng RC5 (`NotBrandMark.tsx` & `build/brand/*`) | Đánh giá |
|---|---|---|---|
| **Wordmark** | **`nốt.`** (chữ thường, mang nét biên tập tinh tế) | `NỐT.` (chữ in hoa sans-serif trong `brand-preview.png`, `wordmark-light.svg` dùng `<text>` sống) | **Lệch định hướng** & `svg_audit` báo `FAIL [live-text]` |
| **Biểu tượng chính** | **Đĩa than tối giản lồng vào chữ “ố” tiếng Việt** | *Resonance*: Đĩa than tím + cung tròn mở (không có chữ `ố` rõ nét trong icon RC5) | Cần trình 3 phương án đối chiếu để chủ dự án chốt |
| **Bảng màu thương hiệu** | Charcoal `#252523`, Warm Cream `#EAE4D8`, Warm Taupe `#A69B87`, Ivory `#F7F5F0` | RC5 ưu tiên tím `#8B5CF6` / `#6D4AFF` + nền tối `#161924` (adaptive theo Windows accent) | Cần tách rõ: **Brand Master** dùng bảng màu ấm cổ điển; **App Shell/Tray** hỗ trợ biến thể mono/adaptive |
| **Kỹ thuật SVG** | Phẳng (flat master), không `<text>` sống, `<= 3` màu, tối ưu 16–32 px | `icon-primary-light.svg`: 6 màu, 2 gradient (`80/100`), `wordmark-light.svg`: `<text>` (`74/100`) | Cần chuyển wordmark sang outlined `<path>` và bổ sung master 1–2 màu phẳng |

---

## 2. Phân tích thị trường & Tránh lối mòn (`search_library.py --industry media-entertainment`)

Từ 30 mẫu chuẩn ngành Media & Entertainment trong thư viện Logo Design:
- **Lối mòn (Clichés) cần tránh**: Nốt nhạc móc đơn thông thường, sóng âm equalizer 3–5 cột, vòng tròn phát tam giác (play button) đơn điệu, gradient neon tím-hồng đại trà.
- **Cơ hội tạo dấu ấn riêng cho NỐT**: Chữ **“ố”** tiếng Việt vốn có cấu trúc hình học tự nhiên gồm vòng tròn `o`, dấu mũ `^` (gợi liên tưởng cần kim / mũi kim đặt lên đĩa) và dấu sắc `´` (nhịp phách / độ nghiêng của kim đọc). Kết hợp điều này với đĩa than tối giản tạo ra một biểu tượng **vừa mang bản sắc Việt Nam, vừa đúng tinh thần Hi-Fi Analog**, không đụng hàng bất kỳ app nghe nhạc quốc tế nào.

---

## 3. Ba phương án Khám phá Biểu tượng & Wordmark (Chưa triển khai Production)

### Concept 1 — “Chữ Ố Đĩa Than” *(Khuyến nghị hàng đầu — Đúng tinh thần bản gốc)*
- **Ý tưởng**: Chữ `ố` cách điệu hình học: thân `o` là đĩa than tối giản với lỗ tâm lệch nhẹ tạo chiều sâu; dấu mũ `^` mảnh sắc nét như góc cần kim / mái vòm âm học; dấu sắc `´` đặt cân đối ở góc phải trên như dấu chấm nhịp.
- **Wordmark**: `nốt.` chữ thường, font editorial serif/humanist tinh chỉnh, dấu chấm cuối màu Warm Taupe `#A69B87`.
- **Khả năng thu nhỏ 16–32 px**: Rất tốt nếu lược bỏ rãnh đồng tâm ở bản `16–24 px`, giữ vòng `o` + lỗ tâm + dấu `^` + dấu `´` dày dặn.
- **Đa nền tảng tương lai**: Đặt trên nền Charcoal `#252523` (Dark) hoặc Warm Cream `#EAE4D8` (Light), dễ đóng khung `squircle` cho Android Adaptive Icon, Android TV và màn hình ô tô.

### Concept 2 — “Monogram Ố & Rãnh Cộng Hưởng” *(Cân bằng giữa Concept 1 & RC5)*
- **Ý tưởng**: Giữ vòng cung cộng hưởng mở của RC5 nhưng khéo léo tạo hình dấu mũ `^` và dấu sắc `´` từ hai nét cắt trên vành đĩa, giúp người nhìn đọc ra chữ `Ố` ở kích thước lớn và thấy đĩa than cân đối ở `16 px`.
- **Ưu điểm**: Chuyển tiếp êm từ RC5 mà không gây sốc thị giác.
- **Rủi ro**: Ở `16×16 px` Windows Taskbar/Tray, nét cắt nhỏ dễ bị nhòe nếu không có biến thể `simplified-small` riêng.

### Concept 3 — “Wordmark Typographic `nốt.` + Dấu Chấm Vinyl”
- **Ý tưởng**: Dùng toàn bộ chữ `nốt.` làm nhận diện chính cho Splash/About/Header, trong đó chữ `ố` mang lỗ tâm đĩa than nhỏ và dấu chấm `.` cuối cùng là một đĩa vinyl mini. App icon dùng riêng chữ `ố` nằm gọn trong ô bo tròn Charcoal `#252523`.
- **Ưu điểm**: Cực kỳ thanh lịch theo phong cách tạp chí/editorial.
- **Nhược điểm**: Yêu cầu chữ `ố` tách lẻ phải đủ độ dày để đứng độc lập làm app icon Windows.

---

## 4. Ràng buộc kỹ thuật bất biến khi triển khai sau khi được duyệt

- **Không đổi** `appId` (`com.losslessplayer.desktop`), tên gói (`lossless-player`), thư mục dữ liệu (`%APPDATA%\Lossless Player`), endpoint (`/doremi-connect`, `_doremi._tcp.local`), hay schema SQLite `v10`.
- Bảng màu `#252523`, `#EAE4D8`, `#A69B87`, `#F7F5F0` là **bảng màu thương hiệu** cho logo/tài liệu/splash/About, **không** ép đè lên theme Sáng/Tối hay màu nhấn do người dùng chọn trong app.
- Mọi SVG master xuất bản sau khi duyệt phải: bỏ `<text>` sống (chuyển thành `<path>`), có `<title>`, có bản flat `<= 2` màu, và đạt `>= 90/100` trên `svg_audit.py`.
