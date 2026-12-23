# NOT_APPROVED_FEATURE_BASELINE.md — Danh mục Chức năng Baseline Được Phê duyệt (R19 + IUR)

- **Nguồn baseline:** `feature/not-v1.2.0-unified` (`c25de13` + R12..R19) kết hợp `IUR-01..15`.
- **Các nhóm tính năng bắt buộc bảo toàn:**
  1. **Audio & Rust Native Core:** FLAC, ALAC, WAV, WASAPI Shared/Exclusive, `nrc04/addon.node`, `nrc15b-analyzer-worker.js`, DSP/EQ, ReplayGain, Intelligent Playback Buffering.
  2. **Spectrum & Visualizer (`NveSpectrumCanvas`):** Now Playing, Focus Vinyl (260 thanh), Orbital (360° Fluid Wave + `orbital-spectrum-toggle`), chuyển mode không nhấp nháy, lưu visibility.
  3. **Static Track Waveform (`HybridWaveformSeekBar` + `waveform-seek.ts`):** 72 thanh tĩnh ổn định trên `MiniPlayer` & `DesktopMiniPlayerApp`, click/drag seek, cập nhật theo bài hát.
  4. **Theme & Personalization:** System Theme (`nativeTheme` + `SYSTEM_APPEARANCE_CHANGED`), Light/Dark, Accent, Custom Background, Album Background, Blur, Overlay, Opacity, Glass UI.
  5. **Library, Cloud & Recap:** Unified Library, Home Editorial Gallery 7 thẻ, Google Drive (`cloudDriveManager`, `DownloadManagerModal`), Year Recap (`RecapExperience`), Listening History.
  6. **Intelligent Update (`IUR-01..15`):** `UpdateService`, `ControlledNsisUpdater`, GitHub Releases, Differential Download, Full Update Confirmation, `release-preflight.mjs`.
