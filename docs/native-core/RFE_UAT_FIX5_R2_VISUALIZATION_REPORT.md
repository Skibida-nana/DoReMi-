# RFE-UAT-FIX5-R2 — Visualization Refinement Report (`AVR`)

## 1. Scientific & Visual Enhancements (`AudioSpectrumAnalyzerModal.tsx`)

- **Spectrogram Color Legend:** Added right-hand vertical gradient bar (`0 dB` to `-100 dB` default) mapped via `dbToColor(db, dbMin, dbMax)` with explicit `dB` ticks.
- **Color Range Controls:** Added `Sàn dB` selector (`-120`, `-100`, `-80`, `-60 dB`) and `Đặt lại góc nhìn & thang dB` button adjusting display contrast immediately without re-decoding audio.
- **Time Axis:** Upgraded from seconds-only (`283.4s`) to `m:ss` clock format (`0:00` .. `4:43`), switching to `m:ss.s` when zoomed (`spanSec < 30s`).
- **Frequency Axis:** Explicit `Hz` / `kHz` ticks (`0 Hz` .. exact Nyquist `22.05 kHz`, `24 kHz`, `48 kHz`, `96 kHz`), plus `0–20 kHz` / `Full Nyquist` toggle for Hi-Res tracks (`> 44.1 kHz`).
- **Hover Inspection:** Displays `time · freq · ~dBFS · channel` on Spectrogram, `freq · Avg / Peak dBFS · channel` on Frequency Spectrum, and `time · [min, max] FS · channel` on Waveform.
- **Resolution & Zoom Honesty:** Footer and zoom controls explicitly label the `256×128` overview matrix and `Zoom hiển thị Nx` (display magnification + left/right pan buttons) without claiming fabricated regional FFT resolution.
- **Metric Tooltips & Provenance:** Added explanatory tooltips distinguishing Sample Peak, True Peak (4x), Integrated LUFS (BS.1770 approx.), LRA, Crest Factor, and `Full-Scale Samples` (`>= 1.0 FS`), while preserving `Source provenance: Unverified`.
