# NRC-15A — Physical UAT Guide (Electron + Rust Native Core Experimental)

**Artifact:** `qa/packaged/nrc15a/win-unpacked/NOT NRC-15A Native Core Experimental.exe`  
**SHA-256:** `7B898FF2A53CDF0E228D4B21D90F3DB47E00458BD4667D2ECBF52F1FC6425654`  
**Native Addon (`resources/nrc04/addon.node`):** `698CB9CB3E51EC743E87116EB18C111AF9DC210CCCEF330C31710E81955596CB`  
**Launch Command (Consolidated NRC-15A Mode, Isolated Profile):**
```powershell
& "qa\packaged\nrc15a\win-unpacked\NOT NRC-15A Native Core Experimental.exe" --nrc15a --diagnostic-profile
```
*(Do not run simultaneously with Windows Stable Host on port `48620`. Original music files remain read-only.)*

---

## Group A — Native Audio & Output Modes (8 Checks)
1. **A1:** Open **Audio Lab / Settings** → verify Native Engine is active (`enabled: true`) and reports actual output device.
2. **A2–A4:** Play local **FLAC 16/44.1**, **FLAC 24/96**, **ALAC `.m4a`**, and **WAV** → confirm smooth playback, accurate clock, and zero stutter.
3. **A5:** Enable **WASAPI Shared Mode** → verify playback, pause, resume, seek, volume, mute.
4. **A6:** Enable **WASAPI Exclusive Mode** (if DAC/device supports) → verify exclusive lock, format negotiation, and fallback to Shared if unsupported/busy.
5. **A7:** Play an unsupported format (e.g., MP3/Opus) → verify seamless fallback to Existing Engine without crash.
6. **A8:** Unplug/switch default Windows output device mid-playback → verify safe recovery/fallback.

## Group B — DSP & Pure Audio (5 Checks)
7. **B1:** Toggle **10-band Graphic EQ** and adjust sliders during playback → verify zero click/pop.
8. **B2:** Toggle **8-band Parametric EQ** (`peaking`/`lowshelf`/`highshelf`) and **Preamp** → verify smooth response.
9. **B3:** Enable **Pure Audio** with EQ/ReplayGain active → verify honest conflict warning and unity bypass (`1.0`).
10. **B4:** Verify **Audio Lab Signal Path** displays truthful active engine, sample rate, bit depth, and DSP state.
11. **B5:** Verify `HARDWARE_BIT_PERFECT_NOT_VERIFIED` honesty notice remains accurate.

## Group C — Playback & Protected UI (6 Checks)
12. **C1–C2:** Rapid **Seek** and rapid **Next/Previous** switching → verify latest generation wins with zero double audio.
13. **C3–C5:** Verify **Focus Vinyl** (arc-following layout, tonearm, radial lyrics), **Standard Lyrics**, and **NỐT Mini** remain intact.
14. **C6:** Close and relaunch → verify **Paused Session Restore** preserves track and position without autoplay.

## Group D — Adaptive Device Profiles (4 Checks)
15. **D1:** On an 8 GB or battery-powered laptop, verify ADPO selects `conservative` (`backgroundConcurrency=1`) while keeping audio quality unchanged.
16. **D2:** On AC desktop (`>=16 GiB` idle), verify ADPO selects `expanded` (`allowNonessentialVisuals=true`).
17. **D3:** Browse Library during local playback → verify zero audio stutter.
18. **D4:** Confirm user's Glass preset (`Crystal`/`Frosted`/`Ambient`/`Solid`) is never overwritten by temporary adaptation.

## Group E — Background, Power & Shutdown (5 Checks)
19. **E1:** Minimize main window during playback → verify audio continues smoothly while hidden non-essential visuals suspend.
20. **E2:** Restore window → verify Focus Vinyl, tonearm, and lyrics resynchronize cleanly (no spin if paused).
21. **E3:** Unplug AC power (battery transition) → verify playback continues uninterrupted.
22. **E4:** Test OS **Sleep/Resume** → verify paused intent is preserved (no unexpected autoplay).
23. **E5:** Close app → verify Task Manager shows **0** orphan `NOT NRC-15A` or Utility Process instances.
