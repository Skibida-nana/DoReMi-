# NỐT v1.2.0 (Windows Unified Release Candidate) — Release Notes

- **Phiên bản:** `1.2.0` (Channel mặc định: `Stable`)
- **Trạng thái:** `READY_FOR_FINAL_PRODUCT_OWNER_PHYSICAL_UAT` (`UNSIGNED_BUILD`)
- **Thư mục đóng gói:** `release/v1.2.0-not-final-stable-candidate/`

## Có gì mới trong NỐT v1.2.0

### 1. Trải nghiệm nghe nhạc & Giao diện hợp nhất (R19 Baseline)
- **Now Playing thiết kế lại:** Thông tin bài hát & lời nhạc editorial bên trái, artwork bên phải, phổ âm toàn chiều rộng và thanh transport 3 vùng.
- **Focus Vinyl:** Đĩa xoay, cần đĩa, thanh tiến trình vòng tròn, phổ âm ngoài đĩa 260 thanh và lời bài hát ôm vòng cung.
- **Orbital Mode:** Sóng Fluid Wave 360° phản ứng theo nhạc, phổ âm ngang qua tâm đĩa và tự dịch chuyển mượt mà khi mở/đóng lời bài hát.
- **Floating Player & NỐT Mini:** Waveform tĩnh chuẩn xác, giữ nguyên trạng thái tiến trình và hỗ trợ kéo tua mượt mà.
- **Home & Playlist Gallery:** Giữ nguyên Gallery 7 thẻ `YOUR MUSIC / YOUR WORLD`, Daily Mix, Continue Listening và Quick Picks.

### 2. Nguồn nhạc & Tính năng mở rộng
- **Google Drive Integration:** Đồng bộ, phát nhạc trực tiếp, artwork và lời bài hát.
- **NỐT Connect & Unified Library:** Hợp nhất thư viện Local, LAN và Remote HTTPS; hỗ trợ Audio Lab, Spectrum/STFT Analyzer (`nrc04` / `nrc15b`) và Year Recap.

### 3. Hệ thống Cập nhật Thông minh (IUR-01 → IUR-15) & "Có gì mới"
- **Cập nhật vi phân (Delta Update):** Sử dụng `electron-updater` + `.blockmap` qua GitHub Releases; các bản cập nhật nhỏ chỉ tải phần khối dữ liệu thay đổi (đo thực tế trên kênh Dev giảm ~95% dung lượng so với bộ cài đầy đủ).
- **Quản lý Kênh & An toàn dữ liệu:** Mặc định kênh `Stable` (hỗ trợ `Beta` và `Dev / Internal` khi người dùng chủ động chọn), không hạ cấp phiên bản, xác nhận trước khi tải Full Installer fallback, đóng Audio Engine/Rust Core/SQLite WAL an toàn trước khi cài đặt và bảo toàn 100% dữ liệu người dùng.
- **Thông báo "Có gì mới" (What's New):** Tự động hiển thị tóm tắt thay đổi một lần duy nhất ở lần mở ứng dụng tương tác đầu tiên sau khi nâng cấp; có nút mở lại trong **Cài đặt → Cập nhật**.

## Artifact đóng gói
- `NOT-1.2.0-x64-setup.exe` (`SHA-256: a5815cc8671e7c4c92a713240de5ae54b78142c175e5069588239844a2492b10`)
- `NOT-1.2.0-x64-setup.exe.blockmap` (`SHA-256: 96294937c884a500726ace26ed81e0ec8883799b6802f322768af2875b5f9553`)
- `latest.yml` (`SHA-256: afb895bbcf1718710a36459554371b5f13b076938a78a12e6c083431f8a9cc10`)
- `NOT-1.2.0-x64-portable.exe` (`SHA-256: 18fdfd5a88b47291b9e9cb8eb4cfc1bac776da8a55e8009079ba60638af6cf1a`)
- `NOT-1.2.0-x64-portable.zip` (`SHA-256: edf028e6627c6947def443db43fa083a1e1679dca9bd4915af49b9f7eaaec5e3`)
- `win-unpacked/NOT.exe` (`SHA-256: e32ce88968c3c83ef9b1b4173a8b9ceaf1543d9a8a4679d79b13397f450b552e`)
