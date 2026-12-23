# NỐT Windows v1.1.0 Release Notes (Candidate)

**Status:** Stable Candidate (`FINAL_WINDOWS_STABLE_RELEASE_APPROVAL_GATE`)  
**Baseline:** `v1.0.0` → `v1.1.0` (Native Core & Resource Optimization Consolidation)

## Highlights
- **Hybrid Electron + Rust Native Core (`Option B`):** Retains Electron stability while offloading heavy DSP, WASAPI playback (`not-windows`), and audio spectrum analysis (`not_audio::acra::spectrum`) to Rust native workers.
- **On-Demand Worker Lifecycle (Zero Idle Overhead):**
  - `NỐT NRC-04 Audio` Utility Process spawns lazily only when Native Audio is active and retires automatically when idle.
  - `nrc15b-analyzer-worker` spawns on-demand when Audio Analyzer runs and retires after 15s idle.
- **Audio Spectrum Analyzer & Spectrogram:** Restored Rust ACRA spectrum analysis (`4096`-pt FFT, `256×128` STFT spectrogram, Sample/True Peak, BS.1770 LUFS/LRA, cancellation support, ADPO-scaled disk cache).
- **Adaptive Device & Power Optimization (ADPO) + IRO:** Orthogonal policy engine scaling cache budgets, background work, and hidden/minimized visual effects without altering user audio quality preferences.
- **Library, Lyrics & Connect:** Preserved SQLite `v10`, non-destructive embedded FLAC/ALAC/WAV lyrics recovery, ISDE tail-`moov` remote optimization, and Electron Connect security.

## Upgrade & Rollback
- **Upgrade:** Install `NOT-1.1.0-x64-setup.exe` over `v1.0.0` (or run `NOT-1.1.0-x64-portable.exe`). Uses `%APPDATA%\Lossless Player` (`com.losslessplayer.desktop`, SQLite `v10`).
- **Rollback:** Reinstall `release/v1.0.0/NOT-1.0.0-x64-setup.exe` or run `release/v1.0.0/NOT-1.0.0-x64-portable.exe`.
- **Signing:** Unsigned internal candidate (`NOT_SIGNED`).
