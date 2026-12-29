# NỐT 2.0 — Windows Visual Before / After Report

**Before Screenshots:** `docs/not-2.0/windows-ui-remediation/screenshots/before/` (`not-2-win-android-refinement.exe`)  
**After Screenshots:** `docs/not-2.0/windows-ui-remediation/screenshots/after/` (`not-2-m05-m06-win-ui-remediation.exe`)  
**Motion Bursts:** `docs/not-2.0/windows-ui-remediation/motion/after/` (`f1`–`f3`, `160 ms` interval)

| Case | Before (`before/`) | After (`after/`) | Verdict |
| :--- | :--- | :--- | :--- |
| `01-now-playing-dark` | Raw LRC tags inline, flat seekbar, saturated left-75% spectrum block | Clean lyrics, two-tier mirrored static waveform seekbar, varied bass/mid/treble spectrum | **PASS** |
| `02-now-playing-light` | Raw LRC tags, flat seekbar, saturated spectrum | Crisp dark-on-light contrast, two-tier mirrored waveform seekbar | **PASS** |
| `03-focus-vinyl-dark` | Uniform radial comb, small `34.9%` vinyl artwork, flat seekbar | Enlarged `80.9%` artwork + 2 outer grooves, tonearm outside rim, natural radial spectrum, two-tier seekbar | **PASS** |
| `04-focus-vinyl-light` | Uniform radial comb, small vinyl artwork, flat seekbar | Light LP grooves, tonearm clearance, readable arc lyrics, two-tier seekbar | **PASS** |
| `05-orbital-dark` | Stair-stepped orbital wings, flat circular ring, small artwork, flat seekbar | Organic 360° + horizontal waves, `80.9%` artwork + 2 grooves, tonearm clearance, two-tier seekbar | **PASS** |
| `06-orbital-light` | Stair-stepped orbital wings, small artwork, flat seekbar | Light LP grooves, balanced contrast, two-tier seekbar | **PASS** |
| `07-menu-now-playing` | Not captured in before | Opens `TÙY CHỌN NOW PLAYING` with Standard-only toggles | **PASS** |
| `08-menu-focus-vinyl` | Not captured in before | Opens `TÙY CHỌN FOCUS VINYL` with Focus-only toggles | **PASS** |
| `09-menu-orbital` | Not captured in before | Opens `TÙY CHỌN ORBITAL` with Orbital-only toggles | **PASS** |
| `10-fullscreen` | Focus Vinyl uniform comb, small artwork | Borderless `1920×1080` Focus Vinyl, `80.9%` artwork, tonearm clearance, two-tier seekbar | **PASS** |
| `11-small-window-1280x720` | Bottom lyric line clipped, raw LRC tags, flat seekbar | Clean `1280×720` (`1296×759` outer) fit, 5 readable lyric lines with smooth bottom fade, two-tier seekbar | **PASS** |
| `12-artwork-seek-preview` | Not captured in before | `3:19` seek preview tooltip visible + GPU `translate3d` artwork parallax with zero edge gap | **PASS** |
| `motion/after/` (`01`, `03`, `05` `f1`–`f3`) | Saturated/uniform frames | Frame-to-frame visualizer amplitude & vinyl rotation confirmed (`05` `f1` shows brief initial async waveform hydration before `f2`–`f3` render) | **PASS** |
