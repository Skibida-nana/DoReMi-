# NOT_SPECTRUM_WAVEFORM_RESTORATION_REPORT.md & Theme Sync Summary

> File này tổng hợp khôi phục **Spectrum, Static Waveform, và System Theme** từ R19 Baseline.

1. **Spectrum (`NveSpectrumCanvas.tsx` + `NowPlayingPage.tsx` + `audio-telemetry.ts`):**
   - Khôi phục đầy đủ `NveSpectrumCanvas` R19 (Focus Vinyl 260 thanh, Orbital 360° Fluid Wave, nút `orbital-spectrum-toggle`, lưu visibility, chuyển mode không flash).
2. **Static Waveform (`HybridWaveformSeekBar.tsx` + `waveform-seek.ts` + `MiniPlayer.tsx` + `DesktopMiniPlayerApp.tsx`):**
   - Khôi phục waveform tĩnh 72 thanh từ R19-02, click/drag seek mượt mà, không polling 80ms gây giật.
3. **System Theme (`system-appearance-service.ts` + `preload/index.ts` + `App.tsx` + `theme-presets.ts`):**
   - Khôi phục đồng bộ `nativeTheme` (`SYSTEM_APPEARANCE_CHANGED`) trên cả Main Window và Mini Player Window theo chuẩn R19-07.
