# IPX-01 FIX2 — Visual Direction Specification

## 1. Focus Vinyl 2.2 — Artistic Eclipse × Physical Turntable
- **Artistic Region**: Đĩa than khổ lớn ở góc trên-phải (`centerX ~ 0.82*stageW`, `centerY ~ 0.24*vh`, tràn tự nhiên cạnh trên & phải) + **Phổ âm cột 360°** chạy trọn chu vi đĩa (crop tự nhiên bởi viewport, không thu nhỏ đĩa).
- **Physical Turntable**:
  - Tốc độ quay **33⅓ RPM (`1.8s/vòng`)** chuẩn đĩa than.
  - Artwork `76%` đường kính + **2 vùng rãnh đĩa than đen mờ đồng tâm** (`76%..88%`, `88%..100%`) + phản chiếu studio tiết chế.
  - **Cần kim độc lập (Eclipse Tonearm)**: Pivot tại góc dưới-phải nhìn thấy (`(645, 905)` trong viewBox), thân kim S-curve vươn lên-trái đặt mũi kim đúng vùng rãnh playable (`r ≈ 238`), hiển thị đầy đủ từ gimbal đến đầu kim.
- **Interaction-Safe Region**:
  - Cụm Title, Artist, Playback Controls, Radial Waveform Seekbar (cung dưới-trái) và Radial Lyrics bố trí ở vùng trái/dưới-trái, hạ trọng tâm hài hòa với đường cong dưới-trái của đĩa và luôn chừa khoảng an toàn ngoài vòng phổ 360°.
- **Immersive Navigation**: Sidebar ẩn tuyệt đối khi ở Now Playing / Focus / Orbital (không tự bật khi rê chuột cạnh trái); nút `Quay lại` và phím `Esc` khôi phục Sidebar trước đó.

## 2. Orbital 2.2 — Expanded Cosmic Soundspace
- Đĩa Full Artwork Circle trung tâm lớn hơn, tốc độ quay **33⅓ RPM (`1.8s/vòng`)**, phổ âm 360° liền mạch + Horizontal Fluid Wave đi qua tâm, không cần kim, không vòng trang trí thừa.
