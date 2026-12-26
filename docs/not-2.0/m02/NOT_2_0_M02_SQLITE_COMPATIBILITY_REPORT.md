# NỐT 2.0 M02 — Rust SQLite & Data Compatibility Report (M02-R05)

- **Crate Evaluated & Selected:** `rusqlite = "0.32"` (`features = ["bundled", "backup"]`) + `unicode-normalization = "0.1"`.
- **Source Verified Against:** Verified M00 consistent backup clone (`backups/m00-consistent-backup-20261226/library.db`, SHA-256 `93EEC309...BB7E9`) — **production `%APPDATA%\Lossless Player\library.db` was NEVER opened or modified**.
- **Test Log:** `docs/not-2.0/m02/logs/m02-r05-r06-tauri-rust-tests.log` (`sqlite_poc::tests` **2/2 PASS**).

## 1. Library Evaluation (`rusqlite` vs Alternatives)

| Criterion | `rusqlite` (`bundled` + `backup`) | `sqlx` (SQLite) | `better-sqlite3` (Electron Legacy) |
|---|---|---|---|
| **Existing Schema v13/v14 Compatibility** | 100% direct SQLite C API parity | Good, macro friction on raw PRAGMAs | Reference baseline |
| **Performance (Desktop Single-User)** | Native C speed, zero async wrapper overhead | Higher overhead per row | Fast, but N-API marshaling cost |
| **Transactions & WAL / Busy Timeout** | Explicit `BEGIN IMMEDIATE`, `Transaction` auto-rollback on drop, `busy_timeout` | Supported | Supported |
| **Online Backup API** | **Built-in `rusqlite::backup::Backup`** | Not exposed natively | `db.backup()` |
| **Packaging** | Statically linked inside Rust exe (0 external DLLs) | Static, larger compile tree | Requires Node ABI `.node` binary |
| **Verdict** | **SELECTED** | Rejected | Retiring with Electron |

## 2. Read-Only Compatibility Proof (Verified M00 Clone)

| Check | Expected (M00 Manifest) | Rust `rusqlite` Observed | Status |
|---|---|---|---|
| `PRAGMA integrity_check` | `ok` | `ok` | **PASS** |
| `PRAGMA foreign_key_check` | `0` violations | `0` violations | **PASS** |
| `tracks` count | `882` | `882` (exact IDs & metadata) | **PASS** |
| Distinct `albums` | `130` named (+1 `NULL` group) | `130` `COUNT(DISTINCT)` / `131` `GROUP BY` | **PASS** *(Note 1)* |
| Distinct `artists` | `107` | `107` | **PASS** |
| `playlists` & `playlist_tracks` order | `5` playlists / `93` ordered entries | `5` playlists / `93` exact `ORDER BY position ASC` | **PASS** |
| `favorites` | `3` | `3` | **PASS** |
| `schema_migrations` | `13` (M00 backup) | `13` | **PASS** |
| `session-restore.v1.json` sibling keys | Readable JSON | Parsed cleanly alongside DB | **PASS** |
| Vietnamese & Unicode Search (`fold_vietnamese`) | `"Đen Vâu — Đi Về Nhà"` → `"den vau — di ve nha"` | Verified NFD diacritic + `đ/Đ → d` folding | **PASS** |
| Pagination & Sorting | `offset=0, limit=25, sort=title` | `total=882, items=25, has_more=true` | **PASS** |

*Note 1:* Real schema inspection caught two concrete details for M04: (a) column name in `tracks` is `sample_rate_hz` (not `sample_rate`) and `playlist_tracks` requires explicit `id`; (b) `tracks.album` contains `NULL` rows, so `COUNT(DISTINCT album)` returns `130` while `GROUP BY album` returns `131` (1 `Unknown Album` bucket) — M04 queries will normalize `COALESCE(album, '')` consistently.

## 3. Isolated Writable Clone Proof (`run_writable_clone_tx_poc`)

Executed strictly inside an isolated temp directory (guarded by `isolation::assert_path_isolated`):
1. **SQLite Online Backup API (`Backup::new`):** Copied live read-only M00 clone to writable clone in 128-page increments (`backup_api_ok = true`).
2. **WAL & Locking:** Enabled `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, `busy_timeout(5000)` (`wal_mode_enabled = true`).
3. **Atomic Transaction Commit:** Inserted test playlist + 2 ordered tracks inside `Transaction` and committed cleanly (`transaction_commit_ok = true`).
4. **Automatic Rollback on Constraint Error:** Inserted valid playlist row then triggered FK violation on nonexistent `track_id` inside `Transaction`; dropping `tx` rolled back cleanly leaving `0` partial playlist rows (`rollback_on_error_ok = true`).
5. **Corrupt Database Fail-Closed:** Wrote invalid header bytes to `m02-corrupt-test.db`; `inspect_readonly` returned structured `Err(SQLITE_INTEGRITY_ERR)` with zero panic (`corrupt_db_rejected = true`).
6. **Post-TX Integrity:** `PRAGMA integrity_check = ok`, `foreign_key_check = 0` (`integrity_after_tx_ok = true`).

## 4. M04 Migration Strategy
1. Keep `%APPDATA%\Lossless Player\library.db` read-only during first-run migration; copy into NỐT 2.0's isolated profile via `rusqlite::backup::Backup`, validate integrity + row counts, and atomically swap.
2. Port all 11 repository modules (`src/main/database/*`) into a dedicated `not-storage` crate running on a single-writer / multi-reader pool off the Tauri UI thread.
3. Add explicit `v14` compatibility and Android `NotLibraryDatabase` v2 logical-integrity parity (`playlist_tracks` remote refs + orphan detector).
