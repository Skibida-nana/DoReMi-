# NOT_UPDATE_RECOVERY_GUIDE.md — Hướng dẫn Khôi phục & Bảo toàn Dữ liệu (IUR-10, IUR-11)

## 1. Dữ liệu người dùng được bảo toàn tuyệt đối ở đâu?

- **Thư mục dữ liệu chính:** `%APPDATA%\Lossless Player\` (được ghim cố định bởi `resolveSafeUserDataPath()`):
  - `library.db` (+ `-wal`, `-shm`): Thư viện nhạc, Playlist, Favorites, Lịch sử nghe, Thống kê, Year Recap, Cài đặt âm thanh, EQ, Kết nối LAN/Remote.
  - `session-restore.v1.json` (+ `.prev.json`): Queue & phiên nghe nhạc đang dở.
  - `artwork-custom/`, `profile-media/`, `connect-catalog-cache/`: Ảnh bìa, giao diện, font, nền tùy chỉnh.
  - `update-settings.json` & `update-recovery.json`: Trạng thái kênh cập nhật và sức khỏe khởi động.
- **Thư mục cài đặt ứng dụng:** `%LOCALAPPDATA%\Programs\NỐT\` (hoặc thư mục do người dùng chọn).
- **Cơ chế bảo vệ:** `deleteAppDataOnUninstall: false` trong `electron-builder.yml` bảo đảm trình cài đặt NSIS **không bao giờ xóa `%APPDATA%\Lossless Player`** khi cập nhật hay gỡ cài đặt.

---

## 2. Khôi phục khi bản cập nhật mới gặp sự cố

1. **Tự động phát hiện lỗi khởi động (`UpdateRecoveryService`):**
   - Trước khi chạy bộ cài mới, NỐT ghi `outcome: "pending"` vào `update-recovery.json` và sao lưu tối đa 1 bộ cài nền trước đó tại `%APPDATA%\Lossless Player\update-recovery\NOT-<prevVersion>-recovery-setup.exe`.
   - Nếu lần mở tiếp theo vẫn ở phiên bản cũ hoặc khởi động thất bại, NỐT ghi nhận `startupHealthy: false` và hiển thị thông báo khôi phục trong **Cài đặt → Cập nhật**.
2. **Khôi phục thủ công an toàn (Documented Recovery Path):**
   - Đóng hoàn toàn `NOT.exe`.
   - (Tùy chọn an toàn) Sao lưu thư mục `%APPDATA%\Lossless Player\`.
   - Chạy bộ cài phiên bản trước tại `%APPDATA%\Lossless Player\update-recovery\NOT-<prevVersion>-recovery-setup.exe` (hoặc bộ cài `release/v1.1.0-not-uxr-fix1-stable-candidate/`).
   - Mở lại NỐT; toàn bộ thư viện và phiên nghe nhạc được giữ nguyên.
3. **Giới hạn:** Không triển khai auto-downgrade tự động vì nếu phiên bản mới có thay đổi schema SQLite trong tương lai, việc tự hạ cấp không có kiểm soát có thể gây lệch schema.
