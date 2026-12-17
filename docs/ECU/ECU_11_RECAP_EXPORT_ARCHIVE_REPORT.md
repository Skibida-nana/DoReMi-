# ECU-11 — Recap Playlists, Archive & Export Report

- **Phase:** `ECU-11` (Recap Export, Smart Playlists & Archive)
- **Status:** `TECHNICALLY_COMPLETE_AWAITING_UAT_03`
- **Core Files:** [recap-service.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/main/services/recap-service.ts), [register-ipc.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/main/ipc/register-ipc.ts), [preload/index.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/preload/index.ts)
- **Acceptance:** `E01–E30` verified.

## Summary
- **Smart Playlists:** Generates `top-songs`, `top-100` (never pads/duplicates when <100 tracks), period favorites, `most-repeated`, `high-fidelity-favorites`, and `recap-soundtrack` via `PlaylistService` with collision-safe naming (never overwrites user playlists).
- **Persistent Archive:** Saves/lists/reopens/deletes versioned `RecapSnapshot` payloads in SQLite `recap_archives`.
- **PNG Image Export:** Offscreen `BrowserWindow` (`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`) captures exact `1080×1920`, `1080×1080`, and `1920×1080` PNGs with embedded local artwork and destroys window in `finally`.
- **JSON & CSV Export:** UTF-8 BOM + strict CSV quoting + formula-injection protection (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`); excludes sensitive local paths and credentials.
