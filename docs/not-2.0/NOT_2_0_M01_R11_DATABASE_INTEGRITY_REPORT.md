# NỐT 2.0 — M01-R11 Database Migration & Logical Integrity Report

**Workstream:** `R11-B`  
**Android Commit:** `637f740` (`fix/not-2.0-m01-android-stabilization`)

## 1. Logical Integrity Hardening (`NotLibraryDatabase.kt`)
Because `playlist_tracks.track_id` relaxed the `REFERENCES tracks(id)` Foreign Key in `DB_VERSION = 2` to allow remote Host tracks, `R11-B` added explicit logical integrity verification (`checkLogicalIntegrity()` + `pruneOrphanedLocalPlaylistEntries()`), wired directly into `verifyIntegrity()`:
- **Valid Local Track**: `track_id` exists in `tracks` table.
- **Valid Remote Reference**: `track_id` is absent from `tracks` AND matches `remote::*` or `host:*`.
- **True Orphaned Local Entry**: `track_id` is absent from `tracks` AND does NOT match `remote::*` / `host:*` -> flagged in `orphanedLocalIds` (`logicalIntegrityOk = false`).

## 2. Real SQLite File Verification (`tests/m01-database-library.test.ts` — 3/3 PASS)
Tested on real temporary SQLite files via `node:sqlite` (`DatabaseSync`) + `.\gradlew.bat testDebugUnitTest --no-daemon`:
1. Real v1 -> v2 migration + idempotent re-run (`migrateV1ToV2Idempotent` called twice -> 0 errors, 0 duplicates).
2. Interrupted migration rollback (`BEGIN IMMEDIATE ... ROLLBACK` -> v1 FK preserved intact).
3. Local-only, Remote-only, and Mixed playlists with exact `position` ordering preserved.
4. Duplicate raw track IDs across distinct hosts (`remote::hostA::track-1` vs `remote::hostB::track-1`) isolated cleanly.
5. Rescan / re-upsert preserves `is_favorite` and `custom_lyrics`.
6. Logical integrity distinguishes valid remote tracks (`validRemoteCount = 3`) vs true orphaned local entry (`orphan-local-999`).
7. Backup v1 & v2 restore relinks local tracks by `uri` even when `tracks.id` UUIDs are regenerated on fresh scan, while preserving remote entries.
8. `PRAGMA integrity_check = ok` and `PRAGMA foreign_key_check = 0` violations.
