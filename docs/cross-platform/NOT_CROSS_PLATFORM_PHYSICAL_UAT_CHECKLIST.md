# NỐT Cross-Platform Physical UAT Checklist (`Windows Host v2.0` + `Android RC13`)

- [ ] **1. Isolated Launch:** Chạy `G:\Source code DoReMi\release\windows-host-v2-uat\Launch-NOT-Host-v2-UAT.cmd` (dùng `%APPDATA%\NOT-Host-v2-UAT`, không đụng `%APPDATA%\Lossless Player` của Stable `v1.2.0`).
- [ ] **2. Install Android RC13:** Cài `G:\NOT-Android-Phone\release\android-phone\rc13\NOT-Android-Phone-1.0.0-rc.13.apk` (`10,123,916` B, SHA-256 `8442CC68BCB824EBDB47AD349E708E4FB24D6D078917251292420F390CBC8D6E`) lên Honor X9e Pro.
- [ ] **3. First-Time Pairing:** Bật Host trên Windows, ghép nối trên Honor X9e Pro (QR/Manual). Kiểm tra danh sách thiết bị trên Host chỉ có `1` bản ghi.
- [ ] **4. Persistent Pairing & Zero Duplicates:** Ngắt kết nối -> Kết nối lại; đóng app / force-stop -> mở lại; đổi Wi-Fi / khởi động lại máy; ghép nối lại -> xác nhận Host vẫn chỉ có `1` bản ghi cho Honor X9e Pro.
- [ ] **5. Host Shuffle:** Phát ngẫu nhiên thư viện/album/playlist từ Server trên Honor X9e Pro -> kiểm tra hàng đợi mới hoạt động và máy Windows không bị đổi bài đang phát local.
- [ ] **6. Autoplay + Host Recommendation:** Chọn 1 bài đơn lẻ trên Server (bật Autoplay), tua gần cuối bài -> xác nhận bài tiếp theo tự động phát.
- [ ] **7. Remote 4G/5G:** Bật Remote Access trên Windows Host, cấp quyền Remote cho Honor X9e Pro, chuyển Honor X9e Pro sang 4G/5G và kiểm tra kết nối/duyệt/phát nhạc (lưu ý kiểm tra đường dẫn `/doremi-connect` theo `NOT_REMOTE_CONNECTION_VALIDATION_REPORT.md`).
- [ ] **8. Visual UAT (`RC13`):** Kiểm tra Standard, Focus Vinyl, Orbital (Portrait & Landscape), Fluid Wave, Controls ON/OFF, Lyrics ON/OFF trên Honor X9e Pro.
