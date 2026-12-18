# UNIFIED_FIX4_ROOT_CAUSE_REPORT.md — NỐT v1.2.0 UNIFIED-FIX4

## Actual Runtime Root Causes for R12 Defects
1. **DEFECT R12-01 (Google Drive playback unavailable)**:
   - `uiStore.isTrackIdPlayable(trackId)` (`src/renderer/src/stores/ui-store.ts`) only handled `isRemoteTrackId(trackId)` (`remote:...`) and `libraryStore.getTrackById(trackId)`, returning `false` for `gdrive:...`.
   - `uiStore.playTrack(trackId, context)` also only handled `isRemoteTrackId`, local `libraryStore`, and `sample`, so clicking Play on any `gdrive:` track fell through to `'Bài hát này hiện không khả dụng để phát.'` before reaching `AudioEngine`.
   - `uiStore` also lacked a `cloudStore.subscribe(...)` listener.
2. **DEFECT R12-02 (No download progress feedback)**:
   - `CloudCacheService.downloadForOffline()` buffered chunks in RAM and `CloudDriveManager.downloadTrackOffline()` never wired `onProgress` to any persistent job table or Electron IPC progress channel.
3. **DEFECT R12-03 & R12-04 (Google Drive mixed into Local Library)**:
   - `uiStore` defaulted `librarySourceId` to `'all'` (`'Tất cả nguồn'`) instead of `'local'` (`'Máy tính này'`), causing Library to mix Local + Google Drive by default.
   - `LibraryService.importFiles()` had no exclusion for `cloud-cache` or configured `offlineStorageDir`.
4. **DEFECT R12-05 (Removing downloaded Google Drive tracks failed/unclear)**:
   - `CloudCacheService.removeOfflineTrack()` lacked `EBUSY`-safe error handling, Library rows lacked a `Xóa bản tải xuống` action, and `cloud_download_jobs` did not exist to track removal state.
5. **DEFECT R12-06 (Desktop Mini Player waveform flat / no movement)**:
   - `mini-player-bridge.ts` only read `sharedWaveformCache.get(...)` and never triggered `analyzeTrackSpectrum` when missing, leaving `waveformBars: null` (uniform `0.22` fallback bars in `HybridWaveformSeekBar`).
   - `MiniPlayerSnapshot` also carried no live audio-reactive telemetry (`liveEnergy`) to drive playhead emphasis in the separate Electron window.
6. **DEFECT R12-07 (Online music connection hard to discover)**:
   - Google Drive connection lived only in Settings; `useLibrarySource` hid `gdrive` when disconnected, and `LibraryPage` had no Source Hub.
7. **REQ R12-08 (User-selectable download destination)**:
   - Added two distinct modes (`offline` vs `export`), `DownloadDestinationModal`, `DownloadManagerModal`, persistent `cloud_download_jobs`, and safe `migrateOfflineStorage`.
