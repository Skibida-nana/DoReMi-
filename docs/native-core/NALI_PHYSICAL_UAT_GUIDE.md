# NALI Physical UAT Guide (`NOT NRC-09 NALI Experimental.exe`)

- **Executable:** `qa/packaged/nrc09/win-unpacked/NOT NRC-09 NALI Experimental.exe`
- **SHA-256:** `30F624B36B33B9E689D609214B9B0A4684D04F9EB20B27E13015D3FEBF2D1669`
- **Enable Native Mode:** Set `DOREMI_ENABLE_NATIVE_AUDIO=1` (or pass `--nrc04-experimental`) and enable **Native Audio Engine** in **Settings → Audio**.

## Compact Checklist (`UAT-NALI-01..06`)

1. **`UAT-NALI-01` — Native EQ & Live Crossfade (Shared Mode):**
   - Play a local FLAC 24-bit/96 kHz track in Native Mode (Shared).
   - Open **Audio Lab**, enable EQ, adjust 10-band Graphic EQ & 8-band Parametric EQ, toggle AutoHeadroom.
   - Expected: Smooth ~20 ms transition with zero clicks/pops; Signal Path shows `DSP Active` (not bypassed).
2. **`UAT-NALI-02` — Live Spectrum & Mute/Volume/Fade:**
   - Enable **Spectrum** in Audio Lab while playing in Native Mode.
   - Expected: Live 32-bin post-DSP spectrum animates smoothly; Mute silences immediately; Fade-in/Fade-out (0.5–3s) behaves smoothly at track boundaries.
3. **`UAT-NALI-03` — Pure Audio Unity Bypass (Exclusive Mode):**
   - Disable Audio Lab EQ, ReplayGain, and Fade; enable **Pure Audio** on a WASAPI Exclusive DAC.
   - Expected: Signal Path shows `DSP Bypass (1.0)` + `Exclusive`; Spectrum meter pauses/disables; DAC locks to source sample rate without audible glitch.
4. **`UAT-NALI-04` — ReplayGain Track/Album:**
   - Play tracks with ReplayGain tags (`track`/`album` modes + prevent clipping).
   - Expected: Perceived loudness normalizes cleanly without distortion.
5. **`UAT-NALI-05` — Large Library Responsiveness (10k+ tracks):**
   - Browse Library, sort by Title/Artist/Added, search Vietnamese diacritics (`thuong nho` -> `Thương Nhớ`).
   - Expected: Instant pagination/search without UI freeze; Play All / Queue preserves full scope.
6. **`UAT-NALI-06` — Unplugged / Default Disabled Safety:**
   - Launch without `DOREMI_ENABLE_NATIVE_AUDIO=1`.
   - Expected: App behaves identically to Stable `v1.0.0` Existing Engine.
