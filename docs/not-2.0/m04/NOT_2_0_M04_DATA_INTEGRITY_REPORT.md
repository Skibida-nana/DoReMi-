# NỐT 2.0 — M04 Data Integrity Report

**Test Suite:** `native/crates/not-storage/tests/m04_migration_and_backup.rs` (4/4 PASS)
**Log:** [not-storage-tests.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/not-storage-tests.log)

## 1. Real M00 Clone Migration Verification (882 Tracks)
- **Source:** `backups/m00-consistent-backup-20261226/library.db` (`SHA-256: 93EEC309B4D6738273E7C71AB8D9C04D48AF92AC00D79B3A493ACA74919BB7E9`)
- **Verified Counts & Logical Parity:**
  - `tracks`: **882** (100% ID & field parity)
  - `albums`: **130** named + **1** normalized NULL group = **131**
  - `artists`: **107**
  - `playlists`: **5** (`93` `playlist_tracks` entries, exact position order preserved)
  - `favorites`: **3**
  - `playback_sessions`: **1,129**
  - `PRAGMA integrity_check`: `ok`
  - `PRAGMA foreign_key_check`: `0` violations
  - Source SHA-256 post-migration: **unchanged**

## 2. Schema v14 & Fault Injection Coverage
- Verified v14 (`client_installation_id`) migration compatibility.
- Verified fault injection: malformed/corrupt DB rejection, missing table detection, idempotent re-run without duplicate records, and rollback leaving source & backup untouched.
- Production DB `%APPDATA%\Lossless Player\library.db` SHA-256 (`DEDD2B33B47588B57135AED932D2DAD3A68CF8DD7323182019B1000B9C26CC19`) verified untouched before and after all tests.
