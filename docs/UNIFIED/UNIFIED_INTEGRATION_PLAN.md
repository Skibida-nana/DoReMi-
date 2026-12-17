# UNIFIED_INTEGRATION_PLAN.md

1. Isolate `G:\NOT_WINDOWS_V1.2.0_UNIFIED` via `git worktree` from `feature/nve-now-playing-redesign` + NVE FIX7 checkpoint.
2. Copy non-overlapping ECU19 subsystems (Google Drive Cloud, Year Recap, Listening History, Motion/Recap CSS & contracts, ECU tests).
3. Apply 3-way patch of ECU19 modified files against `ab1f5fb`.
4. Implement NVE-FIX8: R8 smoke root-cause recovery (`DOREMI_SMOKE_TEST=1`), Queue scrollability (`min-h-0 flex-1 overflow-y-auto overscroll-contain`), Predictive Auto Continue (`appendPreparedRecommendations` + immediate `Next`), Global background theme sync, Light Theme artwork recovery, and Orbital Dual Visualizer (`orbital-horizontal-soundwave` + enhanced `orbital` Fluid Wave).
5. Verify lint, build, 97 Node tests, packaged smoke, and package `UAT-R9`.
