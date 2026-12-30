# NOT_ANDROID_TOUCH_PLAYBACK_RACE_REPORT (UX-03 & UX-04)

- **Chủ sở hữu triển khai:** Codex (`gpt-6.2-astra`, core/native/store) + Antigravity (`NowPlayingPage.tsx` closure & diagnostics wiring).

## 1. UX-04 — Playback Position Rewind (P0)
- **Nguyên nhân gốc:** `acceptAndroidPlaybackState` trong `player-store.ts` chấp nhận mọi snapshot theo thứ tự đến. Một tick `getPlaybackState()` đến trễ sau `seekTo` hoặc resume có thể ghi đè `currentTimeSeconds` về vị trí cũ.
- **Khắc phục:**
  - `AndroidPlaybackCoordinator.kt` gắn `stateSeq`, `trackGeneration`, `seekEpoch` đơn điệu tăng và `lastEventReason` vào mọi JSON phát ra.
  - `player-store.ts` từ chối mọi snapshot có `stateSeq <= lastAcceptedStateSeq`, `trackGeneration < activeTrackGeneration`, hoặc `seekEpoch < activeSeekEpoch` và giữ mục tiêu seek đang chờ cho tới khi nhận xác nhận đúng `seekEpoch`.
  - `saveSessionRestore` / `restoreSessionPausedIfEmpty` kiểm tra rỗng trước khi áp dụng; `setSpectrumActive` không phát sinh seek.

## 2. UX-03 — Intermittent Touch Freeze (P0)
- **Nguyên nhân gốc tìm thấy trong code:** `MainActivity.kt` chạy đồng bộ `getTrackLyrics`, `getLibraryTracks`, và backup I/O trực tiếp trên WebView UI thread; khi I/O chậm sẽ chặn dispatch cảm ứng. Ngoài ra `toggleQueueFromButton` trong `NowPlayingPage.tsx` đọc `ui.nowPlayingRightTab` qua closure có thể cũ, và `MainActivity` gửi sự kiện insets lặp lại.
- **Khắc phục:**
  - Chuyển toàn bộ `libraryCommands` sang `libraryIo` (`Executors.newSingleThreadExecutor()`) giữ đúng thứ tự read-after-write, loại bỏ chặn UI thread.
  - Tạo `src/renderer/src/utils/android-diagnostics.ts` (ring buffer tối đa 200 bản ghi, không chứa token/secret) gắn vào `NowPlayingPage.tsx` & `player-store.ts`.
  - **Giới hạn trung thực:** Lỗi đơ cảm ứng không xuất hiện trong 50 vòng kiểm thử trên emulator (`NOT_Phone_QA`), nhưng xác nhận trên thiết bị vật lý Honor X9e Pro vẫn đang `NOT_RUN` cho tới khi Product Owner UAT.
