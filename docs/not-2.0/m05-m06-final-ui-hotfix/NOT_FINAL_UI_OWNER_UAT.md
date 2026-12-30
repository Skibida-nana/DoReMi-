# NỐT 2.0 — Product Owner Unified UAT Checklist (Windows + Android)

- **Gate Status:** `TECHNICAL_PASS_OWNER_PHYSICAL_UAT_REQUIRED`
- **Windows Package:** `G:\Source code DoReMi\qa\packaged\not-2.0-m05-m06-final-ui-hotfix\windows\NOT-2.0.0-m05.ecosystem-final-ui-hotfix-setup.exe` (or Portable / Unpacked)
- **Android Package:** `G:\Source code DoReMi\qa\packaged\not-2.0-m05-m06-final-ui-hotfix\android\not-android-final-ui-hotfix-debug.apk`

## Checklist UAT Tích Hợp (Owner thực hiện trên máy thật & Honor X9e Pro)
1. **[ ] Windows — Section 3 Progress Contract:** Mở Standard Now Playing, Focus Vinyl, Orbital → đều dùng thanh tiến trình gốc (`lp-slider` / arc), không có waveform seekbar; MiniBar bên dưới dùng **Static Waveform Seekbar** toàn chiều rộng.
2. **[ ] Windows — HOTFIX-01 Static Waveform Zero Flicker:** Phát nhạc 60s, Pause/Resume, Seek, đổi theme → hình dạng cột waveform cố định, không nhấp nháy.
3. **[ ] Windows — HOTFIX-02 MiniBar 3 Vùng:** Kiểm tra 1280×720 và 1440×900 → Left info, Center transport + waveform, Right tools + menu `...` overflow khi thu hẹp cửa sổ.
4. **[ ] Windows — HOTFIX-03 Visualizer Dynamic Range:** Phát nhạc có bass/vocal/transient mạnh → phổ âm Focus/Orbital biến thiên rõ rệt, không đóng khối chữ nhật.
5. **[ ] Windows — HOTFIX-05/06 Audio Lab:** Kéo thanh EQ trong lúc phổ âm chạy → không giật; dải EQ nằm ngay dưới biểu đồ; bật/tắt DSP & đổi Graphic/Parametric mượt.
6. **[ ] Android (Honor X9e Pro) — Section 3 Progress Contract:** MiniBar & Standard Now Playing dùng Static Waveform; Focus Vinyl dùng **curved progress arc mượt** (`data-has-waveform="false"`); Orbital dùng thanh tuyến tính gốc.
7. **[ ] Android (Honor X9e Pro) — HOTFIX-01 Static Waveform Zero Flicker:** Phát nhạc local & LAN 60s trên Standard Now Playing và MiniBar → cột waveform không nhấp nháy.
8. **[ ] Android (Honor X9e Pro) — HOTFIX-03/04 Focus Vinyl Radial Spectrum:** Phổ âm vòng cung phía dưới đĩa vinyl ôm sát viền đĩa, mật độ mịn, nhảy rõ theo nhạc.
9. **[ ] Android (Honor X9e Pro) — HOTFIX-07/08 Audio Lab & Signal Path:** Header 1 dòng gọn gàng, Signal Path hiển thị đúng `AudioTrack (Device)` / `Bypass` / `DSP`, **không** còn `Windows Shared Mixer`, đổi Graphic/Parametric tác động thật.
10. **[ ] Android (Honor X9e Pro) — HOTFIX-09 Album Detail:** Artwork căn giữa, huy hiệu đúng định dạng album nhiều chất lượng, nền đổi theo màu bìa, không lặp mô tả.
11. **[ ] Android (Honor X9e Pro) — HOTFIX-10 Safe Area & Light Mode:** Cuộn tới cuối Album Detail / Library không bị MiniBar + BottomNav che; bật Light Mode → chữ và icon thanh trạng thái (giờ, pin, sóng) đọc rõ.
12. **[ ] Cross-Platform LAN & Audio Fidelity:** Kết nối Honor X9e Pro vào Windows Host mới qua LAN, phát FLAC 16/24-bit & ALAC, tua từ xa, kiểm tra không giật/ngắt.
