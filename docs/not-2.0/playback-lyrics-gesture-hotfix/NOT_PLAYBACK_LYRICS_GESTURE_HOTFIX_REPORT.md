# NỐT 2.0 — Cross-Platform Playback, Lyrics, Visualizer & Gesture Hotfix (R01–R08)

- **Trạng thái:** `TECHNICAL_PASS_OWNER_PHYSICAL_UAT_REQUIRED`
- **Chế độ thực thi:** `ANTIGRAVITY_ONLY` (không sử dụng Codex / Codex CLI)
- **Ngày hoàn thành:** `2026-12-30`

---

## 1. Nguyên nhân gốc (Root Cause Analysis R01–R08)

1. **R01 — Sound Wave mất đoạn cuối bên phải (Windows):**
   - `NowPlayingPage.tsx` (`now-playing-horizontal-spectrum-strip`) gắn `px-5 lg:px-7` gây lùi mép phải 28px so với bản `v1.2.0` (`px-0`).
   - `NveSpectrumCanvas.tsx` chia `barWidth = Math.max(2, ...)` cố định cho `160` thanh và không có `ResizeObserver` vẽ lại khi đổi kích thước.
   - `dsp.rs` (`map_fft_to_bands_smoothed`) quét tới `16,000 Hz` và dùng trung bình cộng tuyến tính cho các dải tần cao (rộng 30–60 FFT bins), làm suy giảm biên độ dải cao so với `v1.2.0`.
   - **Khắc phục:** Khôi phục `px-0`, thêm `computeHorizontalBarLayout` + nội suy tuyến tính + `ResizeObserver` trong `NveSpectrumCanvas.tsx` (Windows & Android), hiệu chỉnh `max_hz = 14_000.0` và `0.70 * peak + 0.30 * rms` trong `dsp.rs` & `NotDspAudioProcessor.kt` (không tạo thanh giả).

2. **R02 — Thu nhỏ tâm đĩa `9% → 5%` (Windows & Android):**
   - `VinylTurntable.tsx` ở cả Windows và Android đang dùng `h-[9%] w-[9%]` (`data-spindle-diameter-pct="9"`).
   - **Khắc phục:** Cập nhật chính xác `h-[5%] w-[5%]` và `data-spindle-diameter-pct="5"` cho Focus Vinyl & Orbital trên cả hai nền tảng, giữ nguyên tâm, kích thước đĩa, artwork, tốc độ quay, cần kim và spectrum rings.

3. **R03 — Android Up Next mất tương tác cảm ứng:**
   - `MobileFocusVinylView.tsx` đặt `touch-none` trên `<svg>` toàn màn hình (`fixed inset-0 z-20`), chặn chạm ngoài cung seek.
   - `PlaybackQueuePanel.tsx` gắn `draggable` HTML5 trên từng hàng `<li>` khiến WebView Android nuốt thao tác chạm/cuộn thành drag-and-drop.
   - `NowPlayingPage.tsx` trên mobile mở `AnchoredPopover` thay vì bottom sheet cảm ứng thống nhất; `AnchoredPopover` còn gắn `mousedown` và gọi `updatePosition()` khi cuộn bên trong.
   - **Khắc phục:** Đặt `pointer-events-none` trên SVG ngoài cung seek (`pointer-events-auto` chỉ trên path/thumb), tắt `draggable` trên thiết bị cảm ứng (`!isCoarseTouch`), thống nhất Up Next trên mobile mở `now-playing-mobile-sheet` (`data-no-swipe="true"`, chặn nổi bọt touch vào root gesture), và nâng `QueueDrawer` lên `z-[85]`.

4. **R04 — Android Orbital bị trùng 2 thanh tiến trình:**
   - `MobilePlaybackControls.tsx` vẽ một track `h-[4px]` riêng và đè lên trên `<input type="range" className="lp-slider">` vốn cũng có `::-webkit-slider-runnable-track` cao `4px` nên hiện 2 thanh lệch nhau.
   - Ngoài ra `LiveVinylTurntable` vẫn nhận `showProgressRing` mặc định `true` trong Orbital mobile.
   - **Khắc phục:** Thêm `.lp-slider-overlay` trong `index.css` với track trong suốt (`background: transparent`), và tắt `showProgressRing={!(layout.isMobileShell && isOrbitalMode)}` trong `NowPlayingPage.tsx`.

5. **R05 — Android không nhận Lyrics (Local & Windows Host):**
   - **Local Android:** `NotLibraryScanner.kt` chỉ dùng `MediaMetadataRetriever` (không đọc `USLT`/`SYLT`/Vorbis `LYRICS`/`©lyr`), khiến `embedded_lyrics` luôn `NULL`; `android-api-shim.ts` chỉ tìm trong `androidTrackCache` 50 bài đầu mà không gọi bridge SQLite.
   - **Windows Host:** `repositories.rs::get_track_lyrics` chưa đọc sidecar `.lrc`/`.txt` cùng thư mục hoặc trích xuất thẻ tag khi thiếu dòng `track_lyrics`; `catalog.rs` trả `format: "plain"` làm `normalizeResolvedTrackLyrics` ép thành `txt` bỏ qua timestamp `[mm:ss]`.
   - **Khắc phục:** Tạo `AndroidLyricsExtractor.kt` (FLAC/MP3/M4A/OGG + sidecar) + command bridge `getTrackLyrics`; sửa `NotConnectClient.kt` (không ép `.lowercase()` lên `trackId`, xử lý 404 sạch); sửa `android-data-contract.ts` nhận `content`/`lyrics`/`rawContent` & auto-detect LRC; nâng cấp `repositories.rs`, `catalog.rs`, `server.rs` trên Windows Host.

6. **R06 — Tự căn giữa dòng Lyrics đang phát (Windows & Android):**
   - Công thức cũ dùng `0.42` chiều cao với padding `14%..26%` khiến dòng đầu/cuối và dòng nhiều hàng không nằm giữa; `MobileFocusVinylView.tsx` thiếu hẳn `useEffect` auto-scroll và bọc `overflow-y-auto` ngoài `NowPlayingLyricsPanel`.
   - **Khắc phục:** Tạo `lyrics-autoscroll.ts` (`computeCenteredLyricScrollTop` căn đúng 50% + `LYRICS_MANUAL_SCROLL_RESUME_MS = 4500`), cập nhật padding `46%..48%`, thêm bảo vệ `programmaticScrollUntilRef` và `isTouchDraggingRef`, nối đủ cho Standard, `MobileFocusVinylView`, và touch-browse trên `OrbitalMinimalLyrics`.

7. **R07 & R08 — Vuốt ngang đổi chế độ & vuốt xuống thoát Now Playing về đúng màn hình trước (Android):**
   - Gom về bộ điều khiển thống nhất `now-playing-gesture.ts` (loại trừ cạnh hệ thống 28px, slider, lyrics, queue, modal; khóa trục X/Y rõ ràng; `Standard ↔ Focus ↔ Orbital` không tự quay vòng; kéo mượt theo tay bằng GPU `translate3d`).
   - Sửa lỗi `st.active = false` trước khi kiểm tra `wasActive` trong `handleMobileTouchEnd`.
   - Lưu `nowPlayingReturnSnapshot` trong `ui-store.ts` khi mở Now Playing để `closeNowPlaying()` khôi phục đúng `route`, `selectedAlbumId`, `selectedArtistName`, `selectedPlaylistId`, `libraryTab`, `searchQuery`, vị trí cuộn; gỡ `subscribeAndroidBackPressed` bị nhân đôi trong `App.tsx`.

---

## 2. Acceptance Matrix

| ID | Kết quả | Bằng chứng kiểm tra |
|---|---|---|
| R01 | **PASS** | `tests/playback-lyrics-visualizer-r01-r02-r06.test.ts` (`360..1920px` phủ 100%), `NveSpectrumCanvas.tsx`, `dsp.rs` (`cargo test` PASS) |
| R02 | **PASS** | Windows & Android `VinylTurntable.tsx` `5%`, Android Emulator `04-android-orbital.png` (`spindlePct: "5"`) |
| R03 | **PASS** | `tests/android-r01-r08-hotfix.test.ts`, Android Emulator `R03_UP_NEXT_FOCUS` (`03-android-focus-upnext.png`) |
| R04 | **PASS** | `tests/android-r01-r08-hotfix.test.ts`, Android Emulator `R04_ORBITAL_SINGLE_PROGRESS` (`sliderCount: 1`, `04-android-orbital.png`) |
| R05 | **PASS** | `AndroidLyricsExtractorTest.kt` + `cargo test -p not-storage -p not-connect` + Emulator `R05_LOCAL_LYRICS` (`lrc`, 6 lines); Host→Android thực tế trên mạng LAN chờ PO UAT |
| R06 | **PASS** | `tests/playback-lyrics-visualizer-r01-r02-r06.test.ts` + `tests/android-r01-r08-hotfix.test.ts` (Windows live playback UI chờ PO UAT) |
| R07 | **PASS** | Android Emulator real `adb shell input swipe` `Standard → Focus → Orbital` & `Orbital → Focus` |
| R08 | **PASS** | Android Emulator real `adb shell input swipe` top-to-bottom từ Now Playing về đúng `Thư viện nhạc` + MiniBar (`05-android-dismissed-to-library.png`) |
| REG-01 | **PASS** | `git status` trên `MiniPlayer.tsx`, `HybridWaveformSeekBar.tsx`, `waveform-seek.ts` sạch 0 thay đổi |
| REG-02 | **PASS** | Windows `cargo test` + Android `testDebugUnitTest` + `android-rc14-regressions.test.ts` PASS |
| REG-03 | **PASS** | Windows `tauri:build` & Android `assembleDebug` (`versionCode=10117`) thành công |
| REG-04 | **PASS** | `release/v1.2.0/win-unpacked/NOT.exe` SHA-256 `E32CE88968C3C83EF9B1B4173A8B9CEAF1543D9A8A4679D79B13397F450B552E` nguyên vẹn |
| Windows Live Window Capture | **NOT_RUN** | Bỏ qua chụp cửa sổ live để không tắt tiến trình UAT `not-2-stable-visualizer-restore` (PID `22520`) đang chạy của Product Owner (`single_instance` lock); `--migrate-m00 --smoke` exit `0` PASS |
| Honor X9e Pro Physical UAT | **NOT_RUN** | Chưa kết nối thiết bị thật qua ADB — chờ Product Owner nghiệm thu |

---

## 3. Đường dẫn Artifact đóng gói mới nhất (`qa/packaged/not-2.0-playback-lyrics-gesture-hotfix/`)

- **Windows Setup EXE:** `G:\Source code DoReMi\qa\packaged\not-2.0-playback-lyrics-gesture-hotfix\windows\setup\NOT-2.0-playback-lyrics-gesture-hotfix-setup.exe`
- **Windows Portable EXE:** `G:\Source code DoReMi\qa\packaged\not-2.0-playback-lyrics-gesture-hotfix\windows\portable\not-2-playback-lyrics-gesture-hotfix-portable.exe`
- **Windows Portable ZIP:** `G:\Source code DoReMi\qa\packaged\not-2.0-playback-lyrics-gesture-hotfix\windows\portable\NOT-2.0-playback-lyrics-gesture-hotfix-portable.zip`
- **Windows Unpacked EXE:** `G:\Source code DoReMi\qa\packaged\not-2.0-playback-lyrics-gesture-hotfix\windows\unpacked\not-2-playback-lyrics-gesture-hotfix.exe`
- **Android Debug APK:** `G:\Source code DoReMi\qa\packaged\not-2.0-playback-lyrics-gesture-hotfix\android\not-android-playback-lyrics-gesture-hotfix-debug.apk`
- **Checksums & Manifest:** `G:\Source code DoReMi\qa\packaged\not-2.0-playback-lyrics-gesture-hotfix\SHA256SUMS.txt`, `BUILD_MANIFEST.json`

---

## 4. Checklist Product Owner Physical UAT (Windows + Honor X9e Pro)

1. **[Windows] R01 Standard Sound Wave:** Mở Standard Now Playing, phát nhạc và xác nhận sóng nhạc phủ kín 100% chiều ngang tới sát mép phải, không bị cụt đuôi.
2. **[Windows & Android] R02 Tâm đĩa 5%:** Mở Focus Vinyl và Orbital, xác nhận lỗ tâm đĩa nhỏ gọn (`5%`), đúng tâm, không đổi kích thước đĩa hay artwork.
3. **[Android] R03 Up Next:** Mở Hàng đợi phát ở cả Standard, Focus Vinyl và Orbital — cuộn mượt, chạm chọn bài phát ngay, nút xóa/trộn hoạt động, đóng lại vẫn vuốt/chạm Now Playing bình thường.
4. **[Android] R04 Orbital Progress:** Trong Orbital, xác nhận chỉ có duy nhất một thanh tiến trình phát nhạc, tua mượt.
5. **[Android] R05 Lyrics Local & Host:** Phát bài có lyrics nhúng / `.lrc` trên máy và bài từ Windows Host — lời bài hát hiển thị đúng và đổi sạch khi chuyển bài.
6. **[Windows & Android] R06 Lyrics Auto-Center:** Bật LRC có timestamp, xác nhận câu đang hát tự cuộn vào chính giữa vùng đọc (kể cả câu dài nhiều dòng), cuộn tay tạm dừng và tự quay lại sau ~4.5s.
7. **[Android] R07 & R08 Gestures:** Vuốt trái/phải mượt giữa `Standard ↔ Focus Vinyl ↔ Orbital` (không kẹt, không đứt nhạc); vuốt từ trên xuống để thoát Now Playing quay về đúng màn hình nguồn (`Library`, `Album`, `Artist`, `Playlist`, `Search`) với MiniBar đang phát.
8. **[REG-01] MiniBar Windows:** Xác nhận MiniBar v1.2.0 giữ nguyên hoàn toàn không thay đổi.
