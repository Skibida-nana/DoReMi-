# ADPO Physical UAT Guide (`NOT NRC-11 ADPO Experimental.exe`)

- **Executable:** `qa/packaged/nrc11/win-unpacked/NOT NRC-11 ADPO Experimental.exe`
- **SHA-256:** `2C2DFEF62C7437C1853B86AF50CEDAE290B05FA4F131DBEC5C399D24BFB39EF9`
- **Activation (PowerShell):**
  ```powershell
  $env:DOREMI_ENABLE_NATIVE_AUDIO = "1"
  $env:DOREMI_ENABLE_ADPO = "1"
  & ".\qa\packaged\nrc11\win-unpacked\NOT NRC-11 ADPO Experimental.exe" --nrc11-adpo
  ```

## Compact Physical Checklist (`ADPO-UAT-01..08`)

1. **`ADPO-UAT-01` — Minimize / Restore Background Playback (Native & Existing):**
   - Play a FLAC/ALAC track, minimize Main window for 30s, then restore.
   - Expected: Continuous audio without stutter/glitch; Focus Vinyl & Radial Lyrics snap smoothly to current playback position on restore.
2. **`ADPO-UAT-02` — Mini Player While Main Minimized:**
   - Minimize Main window with Mini Player open.
   - Expected: Mini Player remains responsive; playback & artwork continue normally.
3. **`ADPO-UAT-03` — Audio Lab Spectrum Hidden Pause:**
   - Enable Spectrum in Audio Lab while playing, minimize Main window, then restore.
   - Expected: Audio stays uninterrupted; spectrum resumes cleanly on restore with zero React errors.
4. **`ADPO-UAT-04` — AC ↔ Battery Transition (On Laptop):**
   - Unplug AC while playing Native DSP / Pure Audio, wait 15s, plug AC back in.
   - Expected: Audio quality/bit-depth/EQ unchanged; no audible click/interruption.
5. **`ADPO-UAT-05` — Host Active While Minimized / Stopped:**
   - Enable Connect Host, stream to a client, minimize Host window (or stop local Host playback).
   - Expected: Client stream continues uninterrupted.
6. **`ADPO-UAT-06` — Sleep / Resume Safety:**
   - Pause playback, put Windows to Sleep, wake Windows.
   - Expected: App remains paused (no unexpected autoplay); resuming plays cleanly.
7. **`ADPO-UAT-07` — 8 GB Laptop Reusable Benchmark Runner (Optional Physical Evidence):**
   - On an 8 GB Windows laptop (no IDE/Rust needed), run:
     `node scripts/nrc11/measure-baseline.mjs "qa/packaged/nrc11/win-unpacked/NOT NRC-11 ADPO Experimental.exe" "qa/logs/adpo/laptop-8gb.json" --nrc11-adpo`
8. **`ADPO-UAT-08` — Rollback / Disabled Safety:**
   - Launch without `--nrc11-adpo` / `DOREMI_ENABLE_ADPO=1`.
   - Expected: App runs cleanly with standard baseline behavior.
