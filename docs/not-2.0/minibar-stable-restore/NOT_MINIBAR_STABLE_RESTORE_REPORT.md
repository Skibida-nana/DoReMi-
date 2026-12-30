# NỐT 2.0 — Báo cáo Khôi phục MiniBar Waveform & Progress theo v1.2.0 Stable

- **Ngày:** 2026-12-30
- **Chế độ thực thi:** `ANTIGRAVITY_ONLY` (Không sử dụng Codex / Codex CLI)
- **Trạng thái:** `TECHNICAL_PASS_OWNER_PHYSICAL_UAT_REQUIRED` (Chờ Product Owner nghiệm thu thực tế — **chưa** tự đánh dấu Owner UAT PASS)
- **Nguồn tham chiếu Stable:** Tag `v1.2.0`, Branch `release/windows-v1.2.0`, Commit `daf090173104ec2b513994eafcfd6d4a78d41f42`, Artifact `G:\Source code DoReMi\release\v1.2.0\`

---

## 1. Các thành phần đã khôi phục

Chỉ sửa đúng phạm vi **Windows MiniBar** và adapter đọc sóng nhạc cục bộ phục vụ nó:

1. **`src/renderer/src/components/MiniPlayer.tsx`**
   - Khôi phục khung viên nang nguyên bản v1.2.0: `h-[78px]`, `rounded-full`, `max-w-[clamp(560px,72vw,1200px)]`, Liquid Glass `.lp-floating-player`.
   - Khôi phục bố cục 3 vùng v1.2.0:
     - **Trái:** Đúng 5 nút điều khiển (`Shuffle`, `Previous`, `Play/Pause`, `Next`, `PlaybackOptionsPopover`).
     - **Giữa:** Artwork `h-11 w-11 rounded-xl`, dòng `Title · Artist` bên trái + `formatSummary` & `MiniPlayerTimeReadout` (`currentTime / duration`) bên phải, và `<HybridWaveformSeekBar className="mt-1" />` toàn chiều rộng bên dưới.
     - **Phải:** `Heart` (Yêu thích), `ListMusic` (Hàng đợi), `PictureInPicture2` (NỐT Mini), `Maximize2` (Mở rộng), thanh chia + `Volume` (`Mute` + `76px` slider kèm tooltip).
   - Gỡ bỏ các thay đổi thử nghiệm M05–M06 (`h-[88px]`, `rounded-[26px]`, `QuickEqPopover`, `PlaybackTransitionControl`, `Audio Lab` button, `MoreHorizontal` overflow menu, và bộ đếm thời gian tách hai đầu).

2. **`src/renderer/src/components/HybridWaveformSeekBar.tsx`**
   - Gỡ bỏ thiết kế sóng nhạc hai tầng bất đối xứng kiểu SoundCloud (`horizonY`, `upperMaxH`, `lowerRatio`, lớp mask 3 canvas).
   - Khôi phục nguyên bản v1.2.0: `SOURCE_ANALYSIS_BINS = 256`, container `h-6`, canvas `h-[22px]`, thanh sóng đối xứng tâm (`y = Math.round((h - barH) * 0.5)`, `gap = 1.5`, `barW >= 1.5`), màu `unplayedColor` / `previewColor` / `accentColor` (`globalAlpha = 0.96`), và con trỏ playhead dọc `2px` (`ctx.fillRect(playheadX - 1, 0, 2, h)`).
   - Dùng `useLayoutEffect` (không `requestAnimationFrame`, không phụ thuộc `isPlaying`) để đồng bộ tức thì với `currentTime` mà không nhấp nháy khi Play/Pause hoặc tua nhạc.
   - **Tauri/Rust Audio Adapter:** Giữ `window.losslessApi.getTrackWaveformPeaks(trackId, 256)` (kết hợp `inflightNativeWaveforms` khử trùng lặp và fallback `analyzeTrackSpectrum` / `decodeTrackWaveformViaWebAudio`), chuẩn hóa qua `normalizeNativeWaveformPeaksV120` về dải `[0.12..1.0]` của v1.2.0 — dữ liệu thật từ file nhạc, không giả lập hay random.

3. **`src/renderer/src/utils/waveform-seek.ts`**
   - Khôi phục `computeAdaptiveWaveformBarCount(widthPx)`: mặc định `84`, dải `48..132` thanh theo công thức `Math.floor(widthPx / 4.5)`.
   - Bổ sung `normalizeNativeWaveformPeaksV120(peaks)` và giữ nguyên Tauri `getTrackWaveformPeaks` shortcut trong `decodeTrackWaveformViaWebAudio`.

4. **Kiểm thử tự động cập nhật / bổ sung**
   - Mới: `tests/minibar-v120-stable-restore.test.ts`
   - Cập nhật hợp đồng MiniBar: `tests/final-ui-hotfix-contract.test.ts`, `tests/windows-ui-remediation.test.ts`

---

## 2. Kết quả kiểm tra kỹ thuật & Đối chiếu thực tế

| Hạng mục | Kết quả | Bằng chứng / Ghi chú |
|---|---|---|
| TypeScript & Unit/Contract Tests | **PASS** | `npm run lint` (`0` lỗi); `53/53` test qua `npx tsx --test` (13 file test); `tauri-m04` `npm run build` PASS |
| Rust Cargo Tests & Release Build | **PASS** | `cargo test` (`10/10` PASS); `npm run tauri:build` tạo thành công EXE + NSIS setup |
| Waveform & Thanh tiến trình vs Stable `v1.2.0` | **PASS** | Đối chiếu trực tiếp 3 bản (`Before` / `Stable v1.2.0` / `After`) ở `1440×900` Dark/Light & `1280×720` Dark |
| Playback Sync (`f1..f4`) | **PASS** | `(bé) · Ngọt` chạy mượt `0:05 → 0:06 → 0:07 → 0:08 / 4:36`, không nhấp nháy |
| Seek (`seek-55pct.png`) | **PASS** | Click tua trên waveform đưa về `2:35 / 4:36` (~56%, tooltip `2:34`), playhead khớp |
| Play/Pause (`paused-state` ↔ `resumed-state`) | **PASS** | Đổi icon `Pause (||)` ↔ `Play (▶)` tại `2:36` → `2:37 / 4:36`, không reset/nhấp nháy waveform |
| Chuyển bài (`next-track.png`) | **PASS** | Chuyển sang `(sau đây là) DỰ BÁO ... · Ngọt` (`0:01 / 3:18`), cập nhật waveform mới sạch |
| Dark / Light Theme & Liquid Glass | **PASS** | `01-minibar-library-dark-1440x900`, `02-minibar-library-light-1440x900`, `03-minibar-library-dark-1280x720` |
| Hiệu năng | **PASS (Không regression)** | Cold `2238 ms`, Warm `2247 ms`, MiniBar Playback `7` procs: Main `46.35 MB` WS / `14.21 MB` Priv, Tree `536.77 MB` WS / `358.54 MB` Priv |
| Phạm vi bảo vệ (`Home`, `Standard`, `Focus Vinyl`, `Orbital`, `Audio Lab`) | **PASS** | Kiểm tra ảnh chụp `04..08` nguyên vẹn, không hồi quy |
| Isolation Guard & Smoke | **PASS** | `--smoke` `exit 0`; `--smoke --data-dir="%APPDATA%\Lossless Player"` `exit 91` |
| `release/v1.2.0/` & `%APPDATA%\Lossless Player` | **NGUYÊN VẸN 100%** | `git status --short release/v1.2.0` trống; SHA-256 `v1.2.0` khớp 100% |

---

## 3. Đường dẫn đóng gói & SHA-256 (`G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\`)

| Thành phần | Đường dẫn | SHA-256 |
|---|---|---|
| **Setup EXE** | `G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\NOT-2.0.0-m05.ecosystem-minibar-stable-restore-setup.exe` | `7bf290cab78982f0b90f6c053c0a02f91902eb27ccb27433aa1d8c9d916594d2` |
| **Portable EXE** | `G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\NOT-2.0.0-m05.ecosystem-minibar-stable-restore-portable.exe` | `0c3cddd7c11fb436630991f7be42d2f805327db65268d3252f3addf67d14c1a9` |
| **Portable ZIP** | `G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\NOT-2.0.0-m05.ecosystem-minibar-stable-restore-portable.zip` | `63a1ad98d446450a3570082821fb7028b0b122eaf42588fc83f4ed1dd8a3e81a` |
| **Unpacked EXE (Chạy trực tiếp)** | `G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\unpacked\not-2-minibar-stable-restore.exe` | `0c3cddd7c11fb436630991f7be42d2f805327db65268d3252f3addf67d14c1a9` |
| **SHA256SUMS.txt** | `G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\SHA256SUMS.txt` | — |
| **Ảnh đối chiếu 3 bản** | `G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\comparison\compare-01-minibar-library-dark-1440x900.png` | — |
| **Ảnh đối chiếu 1280×720** | `G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\comparison\compare-03-minibar-library-dark-1280x720.png` | — |
| **Ảnh Light Mode 1440×900** | `G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\comparison\after-02-minibar-library-light-1440x900.png` | — |
