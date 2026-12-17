# Hướng dẫn Cấu hình Google Drive Cá nhân cho NỐT (Tiếng Việt)

> **Lưu ý bảo mật:** Không bao giờ chia sẻ `client_secret`, mã xác thực (authorization code) hoặc `refresh_token` vào khung chat hay Git. NỐT lưu token được mã hóa bằng Windows `safeStorage` ngay trên máy của bạn.

## 1. Vị trí bản dựng kiểm thử
- Thực thi trực tiếp từ: `G:\NOT_WINDOWS_V1.2.0_ECU\qa\packaged\ecu19-final-uat\win-unpacked\NOT-ECU-QA.exe`

## 2. Tạo Google Cloud Project & Bật Google Drive API
1. Truy cập Google Cloud Console (`https://console.cloud.google.com/`) và tạo một Project mới (ví dụ: `NOT-Personal-Music`).
2. Vào **APIs & Services → Library**, tìm **Google Drive API** và bấm **Enable**.

## 3. Cấu hình OAuth Consent Screen
1. Vào **Google Auth Platform / OAuth consent screen**.
2. Chọn **External** (nếu dùng tài khoản Gmail cá nhân) → điền tên ứng dụng (`NỐT Music`) và email hỗ trợ.
3. Trong mục **Scopes**, thêm scope chỉ đọc: `https://www.googleapis.com/auth/drive.readonly`.
4. Trong mục **Audience / Test users**, thêm đúng địa chỉ Gmail cá nhân của bạn (khi ở chế độ Testing, token làm mới có thể hết hạn sau 7 ngày và NỐT sẽ nhắc kết nối lại).

## 4. Tạo Desktop OAuth Client & Nhập vào NỐT
1. Vào **Clients → Create Client**, chọn Application type là **Desktop app**.
2. Tải tệp JSON cấu hình (`client_secret_*.json`) về máy.
3. Mở NỐT → vào **Cài đặt (Settings) → Google Drive (Cloud Music)** → bấm **Nhập tệp cấu hình OAuth JSON** và chọn tệp vừa tải.
4. Bấm **Kết nối Google Drive** → trình duyệt hệ thống sẽ mở màn hình đăng nhập Google → cấp quyền đọc → quay lại NỐT.

## 5. Chọn thư mục nhạc, Phát nhạc & Nghe Offline
- **Chọn thư mục:** Nhập ID thư mục Google Drive (phần cuối URL `https://drive.google.com/drive/folders/<FOLDER_ID>`) hoặc chọn thư mục gốc, sau đó bấm **Quét thư mục**.
- **Phát nhạc:** Mở **Thư viện** (hoặc **Tìm kiếm**), chọn nguồn **Google Drive** hoặc **Tất cả nguồn** và bấm phát trực tiếp (giữ nguyên byte gốc FLAC/ALAC/WAV).
- **Nghe Offline & Cache:** Trong danh sách bài hát Google Drive, bấm tải Offline để ghim bài hát; xem dung lượng cache tạm / offline và xóa cache tạm ngay trong **Cài đặt → Google Drive**.
- **Ngắt kết nối:** Bấm **Ngắt kết nối** trong Cài đặt để thu hồi token và khóa quyền truy cập tài khoản đó.
