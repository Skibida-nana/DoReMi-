# ADR-003: Rust SQLite Storage Engine & Migration Strategy (`rusqlite`)

- **Status:** Accepted (M02 POC Verified)
- **Date:** 2026-12-26
- **Gate:** G02

## 1. Context
Windows v1.2.0 stores all local library state (26 tables, schema v13/v14) in SQLite via `better-sqlite3` (C++ N-API addon tied to Node ABI 150). Removing Electron/Node requires a native Rust SQLite engine that reads existing user databases with 100% logical compatibility without mutating production data during migration.

## 2. Alternatives Considered
1. **`rusqlite` (`0.32`, `features = ["bundled", "backup"]`)** *(Chosen)* — synchronous, zero-overhead C-API wrapper with bundled SQLite, full `PRAGMA`, `SAVEPOINT`/`BEGIN IMMEDIATE`, and native SQLite Online Backup API (`rusqlite::backup::Backup`), executed on a dedicated DB worker thread/pool (`spawn_blocking`).
2. **`sqlx` (async SQLite)** — heavier compile-time macro/runtime pool overhead, no native Online Backup API binding, unnecessary abstraction for single-user desktop SQLite.
3. **`diesel`** — rigid ORM codegen complicates forward-compatible raw SQLite migrations from existing Electron schema v13/v14.

## 3. Evidence
- **M02 Forensic Verification (`NOT_2_0_M02_DB_PROTECTION_FORENSIC_REPORT.md`):** Confirmed zero user music/library loss between M00 backup (`93EEC309...`) and live DB (`DEDD2B33...`); isolated M01-R11 test leak explained all 3 metadata-only diffs.
- **M02 Read-Only & Writable Clone Verification (`sqlite_poc::tests::reads_verified_m00_clone_and_passes_tx_rollback_backup_and_corrupt_tests` — PASS):**
  - Opened verified M00 clone (`882` tracks, `130` named albums + `1` NULL group, `107` artists, `5` playlists / `93` ordered `playlist_tracks`, `3` favorites, `13` migrations) with `SQLITE_OPEN_READ_ONLY`, `integrity_check = ok`, `foreign_key_check = 0`.
  - Verified Vietnamese diacritic + `đ→d` accent-insensitive search (`unicode-normalization` NFD), pagination (`offset/limit`), and multi-column sorting (`title/artist/album/duration/sampleRate`).
  - Verified **SQLite Online Backup API (`Backup::new`)**, `WAL` mode, `busy_timeout(5000)`, atomic `COMMIT`, automatic `ROLLBACK` on FK constraint violation (`0` partial rows left), post-TX `integrity_check = ok` / `fk = 0`, and fail-closed corrupt DB rejection.

## 4. Decision
Adopt `rusqlite` (`bundled`, `backup`) in a dedicated Rust storage layer (`not-storage` in M04) running off the UI thread, preserving existing SQLite schema v13/v14 tables and migrating user data strictly via Online Backup API into the new Tauri profile on first run.

## 5. Rationale
Matches `better-sqlite3`'s proven synchronous SQLite semantics (`WAL`, `busy_timeout`, `PRAGMA`, `Backup`), requires zero external DLLs on Windows, and eliminates Node ABI rebuild failures permanently.

## 6. Consequences
- **Positive:** Single self-contained static SQLite engine, atomic pre-migration backup via SQLite Backup API, 100% compatibility with v1.2.0/M01 databases.
- **Trade-off:** Must maintain explicit Rust migration scripts + `PRAGMA foreign_keys = ON` parity alongside Android `NotLibraryDatabase.kt` v2 (`playlist_tracks` remote refs without `tracks(id)` FK).

## 7. Migration Path (M04)
1. Never mutate `%APPDATA%\Lossless Player\library.db` in place during initial upgrade.
2. On first launch of NỐT 2.0, offer explicit one-time import via `rusqlite::backup::Backup` into the new NỐT 2.0 profile directory, verify `integrity_check` + `foreign_key_check` + row counts, then atomically rename into place.
3. Port all 11 repository files from `src/main/database/*` to `not-storage` with parity tests against the verified M00 clone.

## 8. Risks
- **SQLite Lock Contention (`SQLITE_BUSY`):** Mitigated by WAL mode, single writer mutex/actor + read pool, and `busy_timeout(5000)`.
- **NULL Album Grouping Discrepancy:** M02 test caught `COUNT(DISTINCT album) = 130` vs `GROUP BY album = 131` (1 NULL album); normalize `COALESCE(album, '')` consistently in M04 queries.

## 9. Rollback Strategy
Original `%APPDATA%\Lossless Player\library.db` stays untouched during Tauri side-by-side install; user can always launch Windows Stable `v1.2.0` (`daf0901`) or restore from `backups/m00-consistent-backup-20261226/`.

## 10. Acceptance Criteria (M04)
- 100% row-level parity across all 26 tables, exact playlist order, Vietnamese/CJK search parity, <20ms p95 paged query on 20,000 tracks, and verified failure-injection rollback tests.
