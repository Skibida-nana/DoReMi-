# NỐT 2.0 — M05–M06 Design Contract

1. **Heritage Lock:** Preserve Windows Stable `v1.2.0` (`daf0901`) & `M04-R20` visual identity (Home, Sidebar, Editorial 7-card Gallery, Standard, Focus Vinyl with tonearm & radial lyrics, Orbital, Liquid Glass, Floating Player, NỐT Mini).
2. **Universal Static Waveform (`R05`):**
   - Full-track real peak+RMS data, cached by `trackId + modifiedAtMs + fileSizeBytes`, async non-blocking.
   - SoundCloud-inspired proportions: thicker bars, even narrow gaps, slightly rounded caps, accent played vs muted unplayed, **ZERO animation**.
   - Honest loading baseline; immediate clear on track switch.
3. **Android Focus Vinyl (`R09`):** Disc size & upper position locked; bottom arc spectrum hugs full visible rim evenly; lyrics layer independent with compositor-only transitions.
4. **Orbital (`R10`):** Dynamic 360° log-spaced FFT spectrum + mirrored horizontal soundwave; distinct from Focus Vinyl.
5. **Dynamic Album Theme (`R11`):** Neutral achromatic palette for monochrome/grayscale covers; zero blue/purple flash on track skip; manual accent & custom background strictly preserved.
