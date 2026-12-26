# NỐT 2.0 M02 — Production Database Protection & Forensic Comparison Report (Section 4)

- **Audit Date:** 2026-12-26
- **Scope:** Read-only forensic verification of `%APPDATA%\Lossless Player\library.db` vs verified M00 consistent backup (`backups/m00-consistent-backup-20261226/library.db`) before any SQLite migration work.
- **Production Safety Verdict:** **PASS — ZERO USER MUSIC/LIBRARY DATA LOSS OR CORRUPTION.** Production database was NOT modified, restored, or overwritten by this audit (`UNTOUCHED_BY_AUDIT = True`).

## 1. Non-Destructive Snapshot & Integrity Verification

To prevent even SQLite WAL `-shm` side-effects on production files, M02 copied `library.db`, `library.db-wal`, `library.db-shm`, and `session-restore.v1.json` into an isolated temporary folder (`%TEMP%\not-2.0-m02-db-audit\`) and materialized the copy using `VACUUM INTO` via `node:sqlite`.

| Target File | Pre-Audit SHA-256 | Post-Audit SHA-256 | Touched by M02? |
|---|---|---|---|
| `%APPDATA%\Lossless Player\library.db` (`5,304,320 B`, `2026-12-26 22:32:14`) | `DEDD2B33B47588B57135AED932D2DAD3A68CF8DD7323182019B1000B9C26CC19` | `DEDD2B33B47588B57135AED932D2DAD3A68CF8DD7323182019B1000B9C26CC19` | **NO (Exact Match)** |
| `%APPDATA%\Lossless Player\library.db-wal` (`53,592 B`, `2026-12-26 22:42:31`) | `CB8729A6E18927C519C3DD990D9A8EC6B7FF87D0B300A64FAE9B9A16B25D667A` | `CB8729A6E18927C519C3DD990D9A8EC6B7FF87D0B300A64FAE9B9A16B25D667A` | **NO (Exact Match)** |
| `backups/m00-consistent-backup-20261226/library.db` (`5,304,320 B`) | `93EEC309B4D6738273E7C71AB8D9C04D48AF92AC00D79B3A493ACA74919BB7E9` | `93EEC309B4D6738273E7C71AB8D9C04D48AF92AC00D79B3A493ACA74919BB7E9` | **NO (Exact Match)** |
| Isolated Consistent Snapshot (`VACUUM INTO`) | `B6E67DE8D3ED83421C50389EB8EE9D291D0133315C9674225ADA57B2521F50FB` | — | Read-only copy |

- **M00 Backup Integrity:** `PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check = 0 violations`.
- **Live Snapshot Integrity:** `PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check = 0 violations`.
- **Automatic Pre-Migration Safety Backup Found:** `%APPDATA%\Lossless Player\library.db.backup-before-migration-2026-12-26T14-33-01-732Z-5867bf` (`5,181,440 B`, `method: sqlite-vacuum-into`, `schemaMigrationsMaxVersion: 13`, `integrityOk: true`, `foreignKeyViolations: 0`).

## 2. Full Logical Data Comparison (26 Tables + Session JSON)

| Domain / Table | M00 Backup | Live Snapshot | Logical Row Parity | Notes |
|---|---:|---:|---|---|
| `tracks` (all IDs & metadata) | 882 | 882 | **EXACT MATCH (`0` diffs)** | `trackIdsExact = true` |
| Distinct Albums (`tracks.album`) | 130 | 130 | **EXACT MATCH (`0` diffs)** | `albumsExact = true` |
| Distinct Artists (`tracks.artist`) | 107 | 107 | **EXACT MATCH (`0` diffs)** | `artistsExact = true` |
| `library_roots` (sources) | 2 | 2 | **EXACT MATCH (`0` diffs)** | — |
| `library_exclusions` | 37 | 37 | **EXACT MATCH (`0` diffs)** | — |
| `playlists` | 5 | 5 | **EXACT MATCH (`0` diffs)** | `playlistsExact = true` |
| `playlist_tracks` (entries & order) | 93 | 93 | **EXACT MATCH (`0` diffs)** | `playlistTracksOrderExact = true` |
| `favorites` | 3 | 3 | **EXACT MATCH (`0` diffs)** | `favoritesExact = true` |
| `track_artwork` | 882 | 882 | **EXACT MATCH (`0` diffs)** | — |
| `track_lyrics` | 882 | 882 | **EXACT MATCH (`0` diffs)** | — |
| `track_metadata_overrides` | 0 | 0 | **EXACT MATCH (`0` diffs)** | — |
| `listening_sessions` | 1,129 | 1,129 | **EXACT MATCH (`0` diffs)** | — |
| `listening_events` | 1,132 | 1,132 | **EXACT MATCH (`0` diffs)** | — |
| `listening_daily_buckets` | 1,189 | 1,189 | **EXACT MATCH (`0` diffs)** | — |
| `listening_event_daily_buckets` | 1,192 | 1,192 | **EXACT MATCH (`0` diffs)** | — |
| `app_preferences` | 2 | 2 | **EXACT MATCH (`0` diffs)** | — |
| `user_profile` | 1 | 1 | **EXACT MATCH (`0` diffs)** | — |
| `cloud_accounts` / `cloud_folders` / `cloud_tracks` | 1 / 1 / 4 | 1 / 1 / 4 | **EXACT MATCH (`0` diffs)** | — |
| `connect_shared_sources` | 1 | 1 | **EXACT MATCH (`0` diffs)** | — |
| `connect_remembered_hosts` / `recap_archives` | 0 / 0 | 0 / 0 | **EXACT MATCH (`0` diffs)** | — |
| **`schema_migrations`** | **13** | **14** | **+1 row (`v14`)** | `014_connect_installation_identity` applied `2026-12-26T14:33:01.787Z` |
| **`connect_authorized_devices`** | **3** | **5** | **+2 test rows + 1 column** | Added `client_installation_id`; all 3 original user devices preserved; 2 test rows `NOT_Phone_QA_R11` added (`15:41Z` authorized, `15:42Z` revoked) |
| **`connect_host_config`** | **1** | **1** | **1 row updated** | `enabled`: `0 → 1`, `updated_at`: `2026-12-26T15:34:52.605Z` |
| `session-restore.v1.json` | 195,116 B | 195,116 B | **Metadata only** | Same structure/bytes; `sequence: 376 → 388`, `savedAtMs` refreshed |

## 3. Root-Cause Attribution & Risk Assessment

1. **Exact Cause:** **Test Environment Isolation Leak during M01-R11 (`R11-C` Host–Client test).** At `2026-12-26 21:33:01 +07:00` (`14:33:01Z`), an M01 build opened `%APPDATA%\Lossless Player` without `--host-v2-uat` / `DOREMI_SMOKE_USER_DATA`, triggering automatic pre-migration safety backup (`library.db.backup-before-migration-2026-12-26T14-33-01-732Z-5867bf`) and forward-only additive migration `014_connect_installation_identity`. Subsequent R11-C runs (`22:34–22:42 +07:00`) flipped `connect_host_config.enabled = 1` and paired/revoked two test device entries (`NOT_Phone_QA_R11`).
2. **Data Integrity Assessment:** Zero unexplained differences (`0` missing tracks, `0` altered playlists, `0` altered favorites, `0` altered history/settings). All 3 pre-existing user devices remain intact.
3. **Owner Advisory (No Auto-Restore):** Production DB was **not** restored automatically. If the Product Owner wishes to return `%APPDATA%\Lossless Player\library.db` strictly to schema v13 for Windows Stable `v1.2.0`, both `backups/m00-consistent-backup-20261226/library.db` and `library.db.backup-before-migration-2026-12-26T14-33-01-732Z-5867bf` are verified intact (`integrity = ok`, `fk = 0`).

## 4. Mandatory M02 Profile Isolation Enforcement

To eliminate any possibility of recurrence in M02+, the Tauri POC implements a **hard preflight guard** (`tauri-poc/src-tauri/src/isolation.rs`):
- Distinct Tauri application identifier: `com.notmusic.poc.m02`.
- Dedicated profile root: `%LOCALAPPDATA%\NOT-2.0-M02-POC\` (`data/`, `db/`, `cache/`, `logs/`, `config/`, `artifacts/`).
- Canonical path validation (`assert_path_isolated`) executes **before** Tauri builder init, **before** every `rusqlite` open, and **before** every audio/Host file access—terminating with exit code `91` (`ISOLATION_VIOLATION`) if any path resolves inside `%APPDATA%\Lossless Player` or `release\v1.2.0`.
