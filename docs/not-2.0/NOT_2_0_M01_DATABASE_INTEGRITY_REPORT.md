# NỐT 2.0 — M01 Database Integrity & Library Reliability Report

**Workstream:** `M01-R01` (`STG0-05`, `STG0-15`)  
**Windows Branch / Commit:** `fix/not-2.0-m01-stabilization` (`5d62ef2`..`db76bf4`)  
**Android Branch / Commit:** `fix/not-2.0-m01-android-stabilization` (`6409291`..`d7cbdf4`)

## 1. Root Causes Resolved
1. **`NotLibraryDatabase.kt` (`STG0-05`)**: Schema v1 defined `playlist_tracks.track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE`, which caused SQLite foreign-key failures whenever remote Host tracks (`remote::<hostId>::<trackId>`) were added to Android playlists.
2. **UUID-coupled Backup/Restore**: `exportUserBackupJson` / `importUserBackupJson` (v1) relied on transient `track_id` UUIDs instead of preserving `track_uri` for relinking across fresh rescans or profile clones.
3. **Missing Library Removal API on Android**: `library-store.ts` called `api.removeTracksFromLibrary`, which was unimplemented on `BridgeContract.kt`, `MainActivity.kt`, `android-bridge.ts`, and `android-api-shim.ts`.

## 2. Changes Implemented
- Upgraded `NotLibraryDatabase.DB_VERSION` from `1` to `2` in `G:\NOT-Android-Phone\android\app\src\main\java\com\losslessplayer\android\NotLibraryDatabase.kt`.
- Added idempotent `migratePlaylistTracksToV2(db)` preserving all existing `playlist_tracks` rows, backfilling `track_uri` from `tracks`, retaining `playlist_id REFERENCES playlists(id) ON DELETE CASCADE`, and removing the `tracks(id)` FK constraint on `playlist_tracks.track_id`.
- Implemented `removeTracksFromLibrary(trackIds)` (DB-only removal + `playlist_tracks` cleanup without deleting physical audio files) and `verifyIntegrity()` (`PRAGMA integrity_check` + `PRAGMA foreign_key_check`).
- Upgraded `exportUserBackupJson()` to `schemaVersion = 2` with `trackEntries` (`trackId` + `uri`) while keeping `importUserBackupJson()` backward-compatible with both `schemaVersion = 1` and `2`.
- Wired `removeTracksFromLibrary` across `BridgeContract.kt`, `MainActivity.kt`, `platform.ts`, `android-bridge.ts`, and `android-api-shim.ts`.

## 3. Verification & Production Data Protection
| Check | Command / Target | Result |
|---|---|---|
| Android SQLite v1->v2 migration + FK + integrity | `node --import tsx --test tests/m01-database-library.test.ts` | PASS (2/2) |
| Android Gradle unit tests (`M01DatabaseAndLibraryTest`) | `.\gradlew.bat testDebugUnitTest --no-daemon` | PASS (BUILD SUCCESSFUL) |
| Windows SQLite & backup safety | `node --import tsx --test tests/database.test.ts tests/phase73-backup-safety.test.ts` | PASS (7/7) |
| Live Windows Stable `library.db` SHA-256 | `%APPDATA%\Lossless Player\library.db` | UNCHANGED (`80F939B38D0E8DB777CD4B18191B20687726C6A897E5F0321CCFBE6FA0F1BC91`) |
