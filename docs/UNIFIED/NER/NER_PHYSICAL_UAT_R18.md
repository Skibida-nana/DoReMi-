# NER_PHYSICAL_UAT_R18.md — Checklist Nghiệm Thu Vật Lý (Product Owner)

- **Artifact**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r18\win-unpacked\NOT-UNIFIED-UAT.exe`
- **Launcher**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r18\Launch-NOT-UNIFIED-UAT.cmd`
- **Trạng thái tổng thể**: `NOT_RUN` (chờ Product Owner nghiệm thu thực tế)

## Bảng kiểm nghiệm thu trọng tâm
- [ ] **1. Floating Player Waveform (`REG-01`)**: Phát nhạc >= 60s, kiểm tra waveform chuyển động liên tục theo nhạc (không giật 1 lần rồi đứng yên), Pause giữ dáng, Resume chạy lại ngay, Pure Audio tĩnh. (`PASS / FAIL / NOT_RUN`)
- [ ] **2. Desktop Mini Player / Minimize Mode (`REG-02`)**: Mở NỐT Mini và thu nhỏ cửa sổ chính, xác nhận waveform phản ứng liên tục theo nhạc (không đứng yên), tua/pause/resume/đổi bài chuẩn. (`PASS / FAIL / NOT_RUN`)
- [ ] **3. Bố cục thanh phát nhạc (`REG-03`)**: Kiểm tra Title · Artist, Time và chiều rộng waveform cân đối trên Floating Player & Desktop Mini Player. (`PASS / FAIL / NOT_RUN`)
- [ ] **4. Đồng nhất vật liệu nút & SegmentedControl (`UI-01`)**: Kiểm tra nút *Mở thử NỐT Mini*, thanh *Thời lượng chuyển mượt (0.5s–3s)*, thanh công cụ *Audio Lab (Graphic/Parametric, Slot A/B, Bypass, Spectrum, Reset Flat)*, *Quick EQ* ở cả Dark & Light mode. (`PASS / FAIL / NOT_RUN`)
- [ ] **5. Context Menu & Overlay**: Mở menu `...` sát đáy và sát mép phải, xác nhận nền đục không xuyên chữ, không viền từng dòng, tự lật trên thanh phát nhạc. (`PASS / FAIL / NOT_RUN`)
- [ ] **6. Thư viện, Connect, Cài đặt, Tìm kiếm**: Xác nhận Thư viện không còn bộ chọn nguồn trùng lặp, Connect gọn gàng, Cài đặt có ô tìm kiếm, Search hiện bìa album thực. (`PASS / FAIL / NOT_RUN`)
- [ ] **7. Giao diện bảo vệ & Google Drive**: Xác nhận Home, Playlist Gallery (7 thẻ), Now Playing, Focus Vinyl, Orbital & Fluid Wave, Google Drive playback/artwork/lyrics nguyên vẹn như R15. (`PASS / FAIL / NOT_RUN`)
