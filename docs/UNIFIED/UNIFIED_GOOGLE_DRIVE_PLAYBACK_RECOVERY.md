# UNIFIED_GOOGLE_DRIVE_PLAYBACK_RECOVERY.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Root Causes Identified
1. `library-store.ts` only synced local SQLite tracks into `AudioEngine.trackCatalog`, omitting `cloudStore.getTrackRecords()`, so `gdrive:*` tracks were missing from `trackCatalog`.
2. `player-store.ts` `verifyTrack` routed `gdrive:*` IDs to `window.losslessApi.verifyTrack(trackId)` (local SQLite), which rejected them as missing files.
3. `audio-engine.ts` attempted to route `gdrive:*` tracks through `nativeAdapter` when Native Audio was enabled instead of `lossless-media://gdrive-track/<accountId>/<fileId>`.

## 2. Fixes Implemented
- `src/renderer/src/stores/player-store.ts`:
  - `verifyTrack` now handles `parseGdriveTrackId(trackId)` against `cloudStore.getSnapshot()` (verifying both `track.status === 'available'` and `account.status === 'connected'`).
  - `syncEngineQueue` and a `cloudStore.subscribe` listener merge `latestLocalTracks` + `cloudStore.getTrackRecords()` into `engine.syncTrackCatalog(...)`.
- `src/renderer/src/player/audio-engine.ts`:
  - Excluded `parseGdriveTrackId(track.id)` from `nativeAdapter.openTrack(...)` so cloud tracks stream cleanly over `lossless-media://gdrive-track/...` with HTTP 206 range support and managed cache.
- **Note on Live Verification**: Live Google Drive playback still requires an authorized physical Google account during Product Owner UAT-R12; automated tests verify catalog merging, `verifyTrack` resolution, URL generation, and native-skip routing.
