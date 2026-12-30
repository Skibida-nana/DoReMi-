# NỐT 2.0 — M06 & M07 Cross-Review Findings Log

Tài liệu ghi nhận kết quả cross-review thực tế giữa **Codex (`codex exec -s read-only`)** và **Antigravity**.

## Round 1 — M06 Stabilization Cross-Review (PASS sau khắc phục)
- **Reviewer:** Codex (`gpt-6.2-astra`, `codex exec -s read-only`) → reviewing Antigravity M06 UI/UX, gesture, layout & Audio Lab (`G:\NOT-Android-Phone`).
- **Raw log:** [codex-review-m06-ui.md](./codex-review-m06-ui.md)

| Mức độ | Phát hiện | Vị trí | Xử lý của Antigravity |
|---|---|---|---|
| Sev1/Sev2 | Android Back khi mở Now Playing từ Settings subpage có thể đóng cả Now Playing lẫn subpage bên dưới | `App.tsx:254`, `SettingsPage.tsx:177` | Đã sửa `SettingsPage.tsx`: bỏ qua sự kiện Back khi `uiStore.getSnapshot().route === 'now-playing'` hoặc `isQueueOpen` |
| Sev2 | Focus arc `handleArcPointerDown/Move/Up` chỉ giữ `dragRatio`, chưa khóa `pointerId` nếu chạm 2 ngón | `MobileFocusVinylView.tsx:228-243` | Đã thêm `arcPointerIdRef` khóa đúng `pointerId` suốt chu kỳ pointer |
| Sev2 | `ResizeObserver` vùng controls Focus chưa re-attach khi xoay Landscape → Portrait trên cùng bài hát | `MobileFocusVinylView.tsx:141-151` | Đã thêm `props.viewportWidth, props.viewportHeight` vào dependency array của `useEffect` |
| Sev2 | Mobile `FrequencyResponseGraph` dùng `aspect-[16/10]` nhưng SVG mặc định `xMidYMid meet` gây lệch tọa độ Y khi kéo | `FrequencyResponseGraph.tsx:267,379` | Đã thêm `preserveAspectRatio="none"` khớp 1:1 với container và canvas |
| Sev2 | Nút Signal Path & Master EQ wrapper trên mobile cao 44px, chưa đủ 48dp | `AudioLabPage.tsx:251,270` | Đã nâng lên `min-h-[48px]` và mở rộng vùng chạm wrapper |
| Nit | `recordTouchDiag` đặt trong state updater của `setMobileStdSheetOpen` | `NowPlayingPage.tsx:828` | Đã chuyển `recordTouchDiag` ra ngoài state updater |

- **Antigravity Review of Codex Lane 1A:**
  - `UX-01` (`lyrics-parser.ts` Win + Android): Tách rõ `NormalizedLyricsContract`, giữ nguyên dấu tiếng Việt, xử lý tốt `v1:`/`bg:` và word timestamps, không ảnh hưởng parser cũ.
  - `UX-03/04` (`AndroidPlaybackCoordinator.kt`, `MainActivity.kt`, `player-store.ts`): Bắt được nguyên nhân gốc thật sự là WebView UI thread chạy đồng bộ I/O local lyrics/library/backup; chuyển sang serial worker và thêm `stateSeq`/`trackGeneration`/`seekEpoch` chống rewind.
  - `UX-10` (`dynamic-color.ts`, `adaptive-artwork.ts`, `not-connect/server.rs`): Phát hiện đúng ngưỡng monochrome bằng chroma RGB + loại bỏ 4% viền, thêm CORS cho Host artwork.
  - `UX-11` (`audio-telemetry.ts`, `NveSpectrumCanvas.tsx`): Giữ telemetry 150ms grace window + seed smoothing envelope khi đổi mode trên Windows, giữ nguyên calibration Sound Wave/Fluid.

## Round 2 — M07 MVP & Security/Data/Playback Independent Review
- Trạng thái: `PENDING` (chạy sau Stage 2).
