# UNIFIED_ARCHITECTURE.md

- **Main Process**: Single Electron main process (`src/main/index.ts`), unified `register-ipc.ts`, SQLite v12 migrations (`migrations.ts`), `profile-service.ts` (including `nvePreferences`), `listening-history-service.ts`, `recap-service.ts`, and `src/main/services/cloud/*` (`lossless-media://gdrive-track/...`).
- **Preload**: Unified `src/preload/index.ts` exposing NVE, Connect, Cloud Drive, Listening History, and Recap IPC contracts.
- **Renderer**: Single `AudioEngine` + `PlaybackQueueController` (with predictive Auto Continue buffer), `uiStore` (with synchronized active-track accent + `nvePreferences` persistence), `cloudStore`, `NowPlayingPage` (Modes A/B/C + Orbital Dual Visualizer + `OrbitalMinimalLyrics`), `RecapExperience`, and `GoogleDriveSettingsSection`.
