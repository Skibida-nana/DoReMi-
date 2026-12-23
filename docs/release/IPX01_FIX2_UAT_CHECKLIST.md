# IPX-01 FIX2 — Physical UAT Checklist (Product Owner)

- **Bản UAT:** `qa/packaged/ipx01-fix2-artistic-immersive-playback-uat/win-unpacked/NOT.exe` (hoặc `NOT-1.3.0-dev.3-x64-setup.exe` / `NOT-1.3.0-dev.3-x64-portable.exe`)

## Kiểm tra Focus Vinyl 2.2
- [ ] **Tốc độ quay 33⅓ RPM**: Đĩa quay mượt ở `1.8s/vòng`; Pause/Resume không nhảy góc quay.
- [ ] **Cần kim đầy đủ**: Nhìn thấy rõ gimbal góc dưới-phải, thân kim S-curve, headshell và đầu kim đặt trên vùng rãnh đĩa; thử tắt/bật cần kim trong menu `...`.
- [ ] **Phổ âm 360°**: Phổ âm cột chạy đủ 360° quanh đĩa (tự crop ở cạnh trên/phải, không thu nhỏ đĩa).
- [ ] **Bố cục không chồng lấn**: Tên bài hát dài, nghệ sĩ, nút phát nhạc, Radial Waveform Seekbar và Radial Lyrics rõ ràng, không chạm đĩa hay phổ âm.
- [ ] **Immersive Navigation (Sidebar)**: Rê chuột sát cạnh trái màn hình trong Standard / Focus / Orbital — Sidebar **không** tự bật ra che nút `Quay lại` hay thông tin bài hát; bấm `Quay lại` hoặc `Esc` khôi phục Sidebar bình thường.

## Kiểm tra Orbital 2.2 & Protected Features
- [ ] Orbital có đĩa lớn, quay 33⅓ RPM, phổ 360° + Horizontal Wave, không cần kim; bật Lyrics đĩa dịch trái mượt.
- [ ] Kiểm tra nhanh Standard Now Playing, Mini Player, Library, Queue, Quick EQ và Theme (Dark/Light/System).
