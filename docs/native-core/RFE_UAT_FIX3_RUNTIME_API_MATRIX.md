# RFE-UAT-FIX3 Runtime API Matrix (Tauri Adapter vs Electron Preload)

**Phạm vi kiểm kê:** `qa/experiments/nrc14-tauri/tauri-preload-shim.ts` đối chiếu với `src/preload/index.ts` (`LosslessDesktopApi` trong `src/shared/types/ipc.ts`).

| Domain | Frontend Method | Electron Behavior | Tauri FIX2 Behavior | Status (FIX2) | Local Playback Dependency | Required Action (FIX3) |
|---|---|---|---|---|---|---|
| App Info | `getAppInfo` | Returns `AppRuntimeInfo` | Calls `app_get_info` | IMPLEMENTED | Yes (Library init) | Preserve |
| App Visibility | `onAppVisibilityChanged` / `getAdpoPolicyState` | Main visibility + ADPO state | Calls `adpo_get_state` / `app:visibility-changed` | IMPLEMENTED | Supporting | Preserve |
| Library Read | `getLibrarySnapshot` | SQLite snapshot | Calls `library_get_snapshot` | IMPLEMENTED | Yes | Extend with `artwork_url`, `artwork_thumb_url`, `artwork_source`, full tags |
| Library Query | `getLibrarySummary`, `queryLibraryPage`, `queryLibraryIds`, `onLibraryDelta` | Bounded SQLite v10 query | Calls `library_*` + delta listeners | IMPLEMENTED | Yes | Preserve & emit delta on rescan/remove |
| Library Import | `importFiles`, `importFolder` | Native dialog + `music-metadata` + artwork | `tauri-plugin-dialog` + `LocalDecoder` probe | PARTIAL (missing tags/artwork) | Yes | Add Symphonia tags + embedded/folder artwork extraction & cache |
| **File Verify** | **`verifyTrack(trackId)`** | **Checks file stat/readability on disk, returns `VerifyTrackResult`** | **STUB `unsupported('Track verify')` -> `exists: undefined` -> `ERR_FILE_MISSING`** | **STUB (P0 BUG)** | **CRITICAL** | **Implement `library_verify_track` in Rust with real fs check & error taxonomy** |
| Library Rescan | `rescanLibrary`, `rescanWatchedFolder` | Re-scans roots & updates status/metadata | Stub `{ ok: false }` / `unsupported` | STUB | Yes (Repair) | Implement `library_rescan` & `library_rescan_folder` |
| Library Manage | `listWatchedFolders`, `removeWatchedFolder`, `removeLibraryRoot`, `removeTracksFromLibrary`, `clearAllImportedMusic` | SQLite folder/track management | Mismatched names (`listLibraryFolders`, `removeLibraryTracks`, `clearAllLibrary`) + stubs | STUB / MISMATCHED | Supporting | Fix method names + implement SQLite commands |
| **Lyrics** | **`getTrackLyrics(trackId)`** | **Custom > External `.lrc` > Embedded** | **Named `getLyrics` instead of `getTrackLyrics`** | **MISMATCHED** | **Yes (Focus Vinyl)** | **Rename to `getTrackLyrics` + keep `.lrc` sidecar resolution** |
| Artwork Custom | `importCustomArtwork`, `removeCustomArtwork` | Custom cover override | Stub `unsupported` | UNSUPPORTED | No (Embedded/Folder first) | Keep honest `CustomArtworkActionResult` (`canceled: true`) |
| Preferences | `getPreferences`, `updatePreferences` | SQLite + JSON preferences | Calls `preferences_get` / `preferences_update` | IMPLEMENTED | Supporting | Preserve |
| Statistics | `recordListeningSession`, `getListeningStatistics` | SQLite listening stats | Wrong name `getStatisticsDashboard` + fake `{ ok: true }` | PARTIAL / MISMATCHED | Supporting | Align names + return `{ qualifiedPlay: false }` honestly or persist |
| Diagnostics | `getDiagnosticLogs`, `recordDiagnosticLog`, `exportPlaybackDiagnosticsJson` | Diagnostic log ring + export | Mismatched names `getDiagnostics` / `recordDiagnostic` + stub | PARTIAL / MISMATCHED | Supporting | Align names |
| Session Restore | `sessionRestoreLoad`, `sessionRestoreSave`, `sessionRestoreClear` | Atomic JSON sidecar | Missing in shim | MISSING | Supporting | Implement `session_restore_*` commands in Rust |
| Playlists / Favorites | `getPlaylistSnapshot`, `toggleFavoriteTrack`, `setFavoriteTracks`, `getPersistedCollections`, `savePersistedCollections` | SQLite playlists & favorites | Missing `toggleFavoriteTrack` / mismatched `getCollectionsSnapshot` | PARTIAL / MISMATCHED | Supporting | Align names + implement lightweight SQLite persistence |
| Connect | `connectGetHostSnapshot`, `connectGetClientSnapshot`, ... | LAN/Remote HTTPS Host & Client | Disabled offline snapshots | UNSUPPORTED (Out of scope) | No | Keep explicitly disabled/offline; no fake success |
| Native Audio | `nativeAudioRequest`, `onNativeAudioEvent` | WASAPI Utility Process | Existing WebView2 WebAudio active | UNSUPPORTED (Out of scope) | No | Align `nativeAudioRequest` contract returning `{ ok: false, code: 'DISABLED' }` |
