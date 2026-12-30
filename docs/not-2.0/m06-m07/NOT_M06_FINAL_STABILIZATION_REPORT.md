# NOT_M06_FINAL_STABILIZATION_REPORT (UX-01..UX-11 + Gate G06)

- **Chế độ thực thi:** `ANTIGRAVITY_CODEX_COLLABORATIVE` (thực thi thật: Codex CLI `gpt-6.2-astra` + Antigravity, kèm Cross-Review Round 1).
- **Trạng thái Gate G06:** `TECHNICAL_PASS` (Honor X9e Pro Physical UAT: `NOT_RUN`).
- **Tóm tắt kỹ thuật:**
  - `UX-01`: Chuẩn hóa `NormalizedLyricsContract` trên cả Windows & Android (`14/14` Win + `20/20` Android tests PASS).
  - `UX-02`: `MobileFocusVinylView` dùng `ResizeObserver` đo chiều cao `controlsRegionRef` (re-attach khi đổi viewport) tránh đè lời lên tiêu đề/nút phát.
  - `UX-03/04`: Chuyển I/O đồng bộ khỏi WebView UI thread trong `MainActivity.kt` sang `libraryIo`; thêm `stateSeq`/`trackGeneration`/`seekEpoch` trong `AndroidPlaybackCoordinator.kt` & `player-store.ts` chống tua ngược.
  - `UX-05/06/07/08`: `App.tsx` giữ persistent background route bên dưới `NowPlayingPage` overlay (50 vòng dismiss `bgMissing: 0`), solid-backed mode backdrop chống nháy đen, khóa `arcPointerIdRef`, chặn double-back `SettingsPage`.
  - `UX-09`: Mobile-first Audio Lab (`GraphicEqPanel`, `ParametricEqPanel`, `FrequencyResponseGraph` `preserveAspectRatio="none"`, `AudioLabPage` >=48dp touch targets + collapsible Advanced DSP).
  - `UX-10`: Loại 4% viền ngoài, nhận diện monochrome theo RGB chroma, `NEUTRAL_ADAPTIVE_FALLBACK_PALETTE`, CORS `Access-Control-Allow-Origin` trên Host artwork (`22/22` Win + `20/20` Android PASS).
  - `UX-11`: `ContinuousSpectrumStateStore` giữ telemetry 150ms qua chuyển chế độ Windows, giữ nguyên calibration `v1.2.0 Restore`.
