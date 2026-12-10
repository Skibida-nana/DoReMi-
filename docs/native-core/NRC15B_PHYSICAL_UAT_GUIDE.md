# NRC-15B — Consolidated Windows Physical UAT Guide

**Candidate Artifact:** `qa/packaged/nrc15b-final-rc/win-unpacked/NOT NRC-15B Final Windows RC.exe`  
**Launch Command:** `"qa\packaged\nrc15b-final-rc\win-unpacked\NOT NRC-15B Final Windows RC.exe" --nrc15b`  
**Status Legend:** `[ ] PASS` · `[ ] FAIL` · `[ ] N/A` · `[ ] NOT_RUN`

---

## Group A — Installation, Data Isolation & Startup
- [ ] **A01** Launch `NOT NRC-15B Final Windows RC.exe --nrc15b` on Windows; verify Cold TTI feels responsive and `NỐT` branding/icon/tray match expected visual identity.
- [ ] **A02** Verify `%APPDATA%\Lossless Player\library.db` (and Windows Stable `v1.0.0`) is preserved untouched when running with `--diagnostic-profile` or isolated profile.
- [ ] **A03** Restart app after changing Theme/Accent/Background/EQ settings; verify preferences and paused session restore persist cleanly.
- [ ] **A04** Verify Task Manager at idle shows 4 Electron processes (`NỐT NRC-04 Audio` and `NỐT ACRA Analyzer` are NOT running at idle).

## Group B — Local Audio & Native WASAPI Playback
- [ ] **B01** Play 16/44.1 FLAC via Native Audio; confirm smooth playback, seek, pause/resume, next/previous.
- [ ] **B02** Play 24/96 or 24/192 Hi-Res FLAC via Native Audio; confirm Signal Path shows actual sample rate & bit depth.
- [ ] **B03** Play ALAC (`.m4a`) via Native Audio; confirm no click/pop, accurate duration & seek.
- [ ] **B04** Play WAV PCM via Native Audio; confirm clean playback and progress timer.
- [ ] **B05** Play MP3/AAC (unsupported by Rust decoder); confirm automatic fallback to Existing Engine without crash.
- [ ] **B06** Switch between WASAPI Shared Mode and WASAPI Exclusive Mode (if supported by DAC/endpoint); verify device busy/invalidated fallback works cleanly.
- [ ] **B07** Unplug or switch default Windows audio device during playback; verify graceful recovery or fallback.
- [ ] **B08** Rapidly scrub/seek 10 times on a Hi-Res FLAC; verify no underrun, no stale audio, and responsive UI.

## Group C — DSP, Equalizer & Pure Audio
- [ ] **C01** Enable 10-band Graphic EQ and adjust sliders live; confirm audible change with zero click/pop.
- [ ] **C02** Enable 8-band Parametric EQ and toggle bands; confirm smooth transition.
- [ ] **C03** Test Preamp & Auto Headroom; confirm no clipping distortion.
- [ ] **C04** Enable Pure Audio; confirm conflict guard warns/disables EQ/ReplayGain/Fade and Signal Path reports unity bypass (`HARDWARE_BIT_PERFECT_NOT_VERIFIED` unless externally measured on physical DAC).

## Group D — Protected UI & Personalization
- [ ] **D01** Verify Editorial Playlist Gallery (7 cards + `YOUR MUSIC YOUR WORLD`) on `Playlists` route.
- [ ] **D02** Open Now Playing & Focus Vinyl; verify rotating vinyl disc, tonearm, and Radial Lyrics arc layout (`UI-BACKLOG-06` preserved).
- [ ] **D03** Switch Light/Dark, Crystal/Frosted/Ambient/Solid, Custom Background, Opacity/Blur/Overlay; verify zero layout breakage.
- [ ] **D04** Test `NỐT Mini` (Standard & Compact modes) and restore main window.

## Group E — Library, Metadata, Lyrics & Audio Analyzer
- [ ] **E01** Open Track Details on a local FLAC/ALAC; verify original file size (`MiB`/`KiB` + exact bytes), original path, Copy/Reveal in Explorer, and Lyrics summary.
- [ ] **E02** Verify Lyrics precedence (`Custom > Sidecar .lrc > Embedded FLAC/ALAC > None`) including Vietnamese Unicode and removing custom lyrics recovers embedded lyrics.
- [ ] **E03** Open Audio Analyzer from **Audio Lab** and from **Track Details**.
- [ ] **E04** Verify real metrics (`Sample Peak dBFS`, `True Peak dBTP`, `Integrated LUFS`, `LRA`, `Crest Factor`, `Full-Scale Samples`), `Spectrogram` (dB legend, `Sàn dB`, axes, zoom), `Frequency Spectrum`, and `Waveform`.
- [ ] **E05** Close Analyzer with `X`, close with `Escape`, close mid-analysis (verify cancellation), and reopen (verify cache hit) while music continues playing uninterrupted.

## Group F — Connect (Two-Machine LAN & Remote HTTPS)
- [ ] **F01** With Host OFF, verify zero listening ports/discovery advertisements and pairing records preserved.
- [ ] **F02** Enable Host Standby on Machine A; pair Machine B via QR/JSON; verify Library Sync, Artwork, and Search.
- [ ] **F03** Stream FLAC & ALAC from Machine A to Machine B over LAN; verify seek, lyrics, and track switching.
- [ ] **F04** Test Remote HTTPS (Tailscale Funnel, if configured) and Smart Connection LAN ↔ Remote handover.
- [ ] **F05** Revoke Machine B from Host; verify immediate access denial; stop Host and verify clean resource release.

## Group G — Low-End Hardware, Background & Power (Physical 4–8 GB / Laptop)
- [ ] **G01** Run on physical 4–8 GB RAM Windows laptop; verify ADPO enters `conservative` mode (`allowNonessentialVisuals` / bounded caches) while audio quality remains unchanged.
- [ ] **G02** Minimize main window (without Mini Player) during playback; verify CPU drops, vinyl/spectrum animations pause, and audio continues cleanly.
- [ ] **G03** Restore window after 2+ minutes minimized; verify artwork, lyrics, and rotation state resync cleanly.
- [ ] **G04** Unplug AC power (Battery / Battery Saver); verify smooth playback without glitches.
- [ ] **G05** Put laptop to Sleep and Resume; verify clean audio/Connect recovery.
- [ ] **G06** Run 60-minute continuous playback + browsing + Analyzer open/close soak; verify no memory runaway and 0 orphan processes after exit.
