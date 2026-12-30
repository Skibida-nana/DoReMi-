# NOT_ANDROID_AUDIO_LAB_MOBILE_UX_REPORT (UX-09)

- **Phạm vi:** Chỉ tối ưu UI mobile (`layout.isMobileShell`) trên `G:\NOT-Android-Phone\`; giữ nguyên 100% Audio Lab desktop Windows và thuật toán DSP `NotDspAudioProcessor.kt`.
- **Thay đổi đã triển khai:**
  - `GraphicEqPanel.tsx`: Trên mobile thay 10 cột hẹp bằng dải pill chọn băng tần (`min-h-[52px] min-w-[66px]`), thanh kéo toàn chiều rộng (`h-12`) kèm nút tinh chỉnh `-0.5 / +0.5 dB` (`min-h-[48px] min-w-[48px]`) và nút `0 dB`.
  - `ParametricEqPanel.tsx`: Dải pill `B1–B8` (`min-h-[52px]`) + thẻ chỉnh 1 band với slider 48dp cho Frequency / Gain / Q và `CustomSelect` `h-12`.
  - `FrequencyResponseGraph.tsx`: `aspect-[16/10] min-h-[188px]` trên mobile kèm `preserveAspectRatio="none"` (khắc phục từ Cross-Review Round 1 để tọa độ kéo không bị lệch theo trục Y).
  - `AudioLabPage.tsx`: Thu gọn `Preamp, Auto Headroom & ReplayGain` vào accordion `min-h-[48px]`, nâng nút `Signal Path` & `Master EQ` lên `min-h-[48px]`.
- **Kiểm thử:** `npm run lint` + `android-m06-ui-motion-ux02-ux09.test.ts` PASS. Ảnh chụp trực tiếp tab Audio Lab trên emulator cần xác minh thêm trong Owner UAT.
