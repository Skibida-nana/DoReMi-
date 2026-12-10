# NALI-UAT-FIX1 Physical UAT Guide (Compact)

- **Executable:** `qa/packaged/nrc09-uat-fix1/win-unpacked/NOT NRC-09 NALI UAT FIX1 Experimental.exe`
- **SHA-256:** `B7F365362F545C9D9FC708CDBA3678137F6EBB394A2B967E983B43EC0F06425C`
- **Activation (PowerShell):**
  ```powershell
  $env:DOREMI_ENABLE_NATIVE_AUDIO = "1"
  & ".\qa\packaged\nrc09-uat-fix1\win-unpacked\NOT NRC-09 NALI UAT FIX1 Experimental.exe"
  ```

## Focused Checks (`FIX1-01..10`)

1. **`FIX1-01` (Audio Lab Crash):** Open **Audio Lab** from sidebar 3 times while paused and while playing in both Existing & Native Engine -> no Error Boundary / React #185.
2. **`FIX1-02` (Graphic EQ 10-Band, Native):** Enable EQ in Graphic mode, boost 62 Hz & 8 kHz (+6 dB), cut 1 kHz (-6 dB) -> audible tonal change without glitch.
3. **`FIX1-03` (Parametric EQ 8-Band, Native):** Switch to Parametric mode, test Peaking, LowShelf, HighPass, Notch -> audible frequency/Q/gain response matches curve.
4. **`FIX1-04` (EQ Toggle Click/Pop, Native & Existing):** Toggle EQ ON/OFF repeatedly during continuous music (both Native & Existing Engines) -> smooth transition, no sharp click/pop.
5. **`FIX1-05` (Rapid Slider Drag):** Drag a Graphic or Parametric band continuously -> smooth audio, no lag/crash.
6. **`FIX1-06` (Preamp):** Adjust Preamp (-6 dB / +6 dB) -> clear level change without distortion.
7. **`FIX1-07` (Auto Headroom):** Boost multiple overlapping bands (+6 dB) with Auto Headroom ON vs OFF -> Auto Headroom attenuates headroom to avoid clipping.
8. **`FIX1-08` (Playback-Bar Quick EQ Sync):** Change preset or toggle EQ from Playback Bar Quick EQ, open Audio Lab -> identical state.
9. **`FIX1-09` (Pure Audio Bypass):** Turn off EQ/ReplayGain/Fade and enable Pure Audio -> Signal Path shows `DSP Bypass (1.0)`, EQ sliders do not alter sound.
10. **`FIX1-10` (Default Disabled Safety):** Launch without `DOREMI_ENABLE_NATIVE_AUDIO=1` -> Existing Engine works cleanly, no Native regression.
