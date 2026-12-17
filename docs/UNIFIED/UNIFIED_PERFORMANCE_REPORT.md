# UNIFIED_PERFORMANCE_REPORT.md

- **Dual Visualizer Telemetry:** Single shared `BoundedAudioTelemetrySession` (bounded <= 256 bins); `NveSpectrumCanvas` renders at canvas level with zero per-frame React state updates and suspends `requestAnimationFrame` when hidden/paused/Pure Audio.
- **Predictive Auto Continue:** Bounded to `<= 8` prepared recommendations, triggered only when `upcoming.length < 5` with stale-request token guard.
- **Theme Sync:** Cached via `getCachedAdaptiveArtworkTheme` per track/theme change, never per audio frame.
