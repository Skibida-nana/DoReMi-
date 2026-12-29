# NỐT 2.0 — M05–M06 Motion & Performance Contract (R13 / R14)

1. **No External Animation Libraries:** CSS transitions, Web Animations API, and bounded Canvas (`NveSpectrumCanvas`) suffice; GSAP was evaluated via `gsap-core`/`gsap-performance` skills and intentionally not added.
2. **Compositor-Only Transitions:** Android Focus Vinyl lyrics overlay uses strictly `opacity` and `transform: translate3d(0, ..., 0)`; layout transitions (`left`/`top`) on `mobile-focus-disc-anchor` were removed to eliminate disc jitter and size jumps.
3. **Static Waveform Rule:** `HybridWaveformSeekBar` runs **zero** `requestAnimationFrame` loops and **zero** bar-height animations; repaints occur only on track peaks, progress, hover, resize, or theme change.
4. **Idle & Hidden Suspension (`NveSpectrumCanvas.tsx`):**
   - When `isHidden || !spectrumEnabled || pureAudioRequested || reducedMotion`, the canvas clears immediately (`smoothed.fill(0)` + `clearRect`) and suspends `requestAnimationFrame`.
   - When paused and residual smoothing decays to zero (`!isPlaying && !hasResidual`), RAF suspends until `isPlaying` resumes.
5. **Reduced Motion:** `prefers-reduced-motion` disables non-essential transitions and snaps overlays instantly.
