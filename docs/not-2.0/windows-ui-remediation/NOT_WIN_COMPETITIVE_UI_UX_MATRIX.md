# NỐT 2.0 — Competitive UI/UX Matrix (Windows Desktop)

| Dimension | SoundCloud (Web/TV) | Apple Music / Spotify Desktop | Plexamp / Roon / ZYXX | Poweramp / AIMP / foobar2000 | Applicable Lesson for NỐT 2.0 Windows |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Now Playing Layout** | Waveform-anchored bottom bar + ambient backdrop | Split editorial / lyric focus + centered transport | Minimalist artwork-forward stage | Dense multi-panel technical layout (anti-pattern for NỐT) | Keep NỐT's minimal 2-zone Standard, asymmetric Focus Vinyl, and centered Orbital without technical clutter |
| **Artwork Ratio & Vinyl** | Square cover with scrub responsiveness | Large square hero cover (`clamp` responsive) | Large disc/label ratio (~80–84%) | Small/utility cover | Expand Focus/Orbital artwork to `80.9%` (`338/418`) with 2 outer LP grooves and clean tonearm clearance |
| **Static Waveform Seekbar** | Signature two-tier mirrored bars (upper + dimmer lower reflection) | Thin linear scrubber | Static track waveform contour | Configurable static seekbar | Implement adaptive 160–440 bar two-tier mirrored seekbar (`64%` horizon, `52%` lower reflection) |
| **Realtime Spectrum** | N/A (static waveform primary) | Subtle ambient motion | Clean separation from seekbar | 32–128 band log-FFT with smooth decay | Strictly separate 1024-pt/30Hz realtime spectrum from static seekbar; use `tanh` soft-knee to avoid ceiling plateau |
| **Seek Interaction** | Hover preview time + drag scrub | Click/drag scrubber | Click/drag waveform | Immediate scrub | Separate `hoverInfo` / `seekPreview` from seek-on-release commit (`pointerup`) + GPU `translate3d` artwork parallax |
| **Lyrics Presentation** | Timed transcript | Clean synced lines + soft top/bottom mask | Clean synced lines | Raw/synced tags | Strip all `[ti:]/[ar:]/[by:]` & `<mm:ss.xx>` tags in parser; keep word timings structured |
| **Responsive & Themes** | Dark/high-contrast | Adaptive album palette + Light/Dark | Dark-first audiophile | Skin-dependent | Preserve Light/Dark contrast tokens + `76px` Sidebar clearance across `1280x720`..`1920x1080` |
| **Distinctive Strength** | Best-in-class mirrored waveform | Typography & editorial spacing | Hardware-grade audio restraint | DSP transparency | Synthesize SoundCloud's mirrored seekbar + ZYXX vinyl presence + Apple Music typography into NỐT's own identity |
