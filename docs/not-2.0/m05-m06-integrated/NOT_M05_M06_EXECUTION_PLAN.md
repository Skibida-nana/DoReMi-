# NỐT 2.0 — M05–M06 Integrated Execution Plan

- **Phase:** `M05-HOTFIX-02 + M06 Integrated Reliability & Design Evolution`
- **Coordination:** Anti (Lead Coordinator, Governance, UI/UX, Design Heritage, Motion, Visual Regression, Integration) + Codex (`codex-cli 0.172.0` for Independent Technical Review & Native/Rust/Android Verification)
- **Philosophy:** `PRESERVE WHAT WORKS — IMPROVE WHAT DOESN'T — ADD WHAT MATTERS.`
- **Checkpoints:**
  - Windows M05-HOTFIX-01 freeze: `1a05feb` (`fix/not-2.0-m05-hotfix01-connect-reliability`) → Active branch `feature/not-2.0-m05-m06-integrated`
  - Android M05-HOTFIX-01 freeze: `53ef4d8` (`fix/not-2.0-m05-hotfix01-android-connect`) → Active branch `feature/not-2.0-m05-m06-android-integrated`
  - Windows Stable `v1.2.0`: `daf0901` (Protected, untouched)

## Ordered Gates & Milestones
1. `R00`: Baseline checkpoint, branch isolation, shared memory, skill audit.
2. `R01–R03` (`M05-HOTFIX-02`): Reconnect loop fix, Windows/Android waveform & FFT telemetry pipeline fix, Android lyrics/visualizer decoupling → **G05 Internal Technical Gate**.
3. `R04–R14` (`M06 Design Evolution`): Heritage audit, Universal Static Waveform, Android Home optimization, MiniPlayer polish, Standard Adaptive Portrait/Landscape, Focus Vinyl arc spectrum fix (disc size locked), Orbital 360° dynamic FFT, Dynamic Album Theme monochrome fix, Liquid Glass & Motion Contract.
4. `R15–R22`: UX journey validation, Automated regression, Two-Agent Independent Review (Codex + Anti), Clean Packaging (`qa/packaged/not-2.0-m05-m06-integrated-uat/`), Real Visual Capture & Subagent Audit, Benchmarks & Emulator E2E/Stress, 19 Mandatory Reports & Final Gate Verdict.
