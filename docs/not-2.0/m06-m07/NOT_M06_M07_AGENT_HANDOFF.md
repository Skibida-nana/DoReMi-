# NỐT 2.0 — Agent Handoff Contracts (Antigravity <-> Codex)

## Handoff 1: Codex -> Antigravity (M06 Core Contracts)
1. **UX-01 (`lyrics-parser.ts`):**
   - `parseLyrics` và `groupTimedLyrics` trả về `cleanText` đã loại bỏ `<mm:ss.xxx>` và tiền tố cấu trúc `v1:`/`v2:`/`bg:`. `normalizeLyricsDocument(raw, { trackId, sourceId, lyricsVersion })` cung cấp full contract gồm `words[]` nếu cần sau này.
   - `NowPlayingLyricsPanel.tsx`, `MobileFocusVinylView.tsx`, `OrbitalMinimalLyrics.tsx` chỉ hiển thị `line.text` / `cleanText` đã chuẩn hóa.
2. **UX-03/04 (`player-store.ts` & `AndroidPlaybackCoordinator.kt`):**
   - `AndroidPlaybackCoordinator` phát `stateSeq`, `trackGeneration`, `seekEpoch` tăng đơn điệu.
   - `player-store.ts` tự động loại bỏ snapshot cũ. Antigravity đảm bảo mọi tương tác mở/đóng Lyrics, Up Next, EQ, Menu trong `NowPlayingPage.tsx` và `MobilePlaybackControls.tsx` **không bao giờ** gọi `seek()` hoặc `restoreSession()`.
   - `android-diagnostics.ts` cung cấp `recordTouchDiag(...)` để `now-playing-gesture.ts` và `OverlayLayer.tsx` ghi dấu vết khi test 50 vòng.
3. **UX-10 (`adaptive-artwork.ts` & `dynamic-color.ts`):**
   - `AdaptiveArtworkTheme.palette.isMonochrome` phản ánh chính xác ảnh đen trắng/trung tính; tất cả `darkZoneAccentHex`, `lightZoneAccentHex`, `focusAccentHex` là tông trung tính (`#E4E4E7` / `#27272A`) khi monochrome, và `NEUTRAL_ADAPTIVE_FALLBACK_PALETTE` khi thiếu artwork.
   - Antigravity nối các consumer UI dùng đúng `adaptiveTheme` khi `dynamicAlbumColors` bật (không rơi về `#10B981` xanh lá).
4. **UX-11 (`audio-telemetry.ts` & `NveSpectrumCanvas.tsx`):**
   - `ContinuousSpectrumStateStore` giữ buffer 64-band liên tục khi chuyển mode. Antigravity không reset key/destroy wrapper canvas bằng `Date.now()` hay `key={mode}` gây mất state khi không cần.

## Handoff 2: Codex -> Antigravity (M07 Feature Flags, Moments & Adaptive Library)
- Cập nhật sau khi hoàn thành G06 Gate và triển khai M07 core contracts.
