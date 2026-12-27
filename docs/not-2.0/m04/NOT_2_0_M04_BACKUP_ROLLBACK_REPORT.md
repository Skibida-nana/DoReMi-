# NỐT 2.0 — M04 Backup & Rollback Report

**Module:** `native/crates/not-storage/src/backup.rs`

## 1. Isolated Backup & Restore Pipeline
- Uses SQLite Online Backup API (`rusqlite::backup::Backup`) so WAL-mode databases are copied consistently without missing uncommitted WAL frames.
- Writes to a `.staging` file, runs `PRAGMA integrity_check` and `PRAGMA foreign_key_check`, and atomically promotes only after verification.
- Backup creation and restore are blocked from targeting `%APPDATA%\Lossless Player` by `guard.rs` / `isolation.rs`.

## 2. Rollback Guarantees
- Failed migrations or corrupt backup imports abort before target promotion, leaving source DB and prior backups intact.
- Forced v14 -> v13 schema downgrade is prohibited.
- Consistent M00 backup (`backups/m00-consistent-backup-20261226/library.db`, SHA-256 `93EEC309B4D6738273E7C71AB8D9C04D48AF92AC00D79B3A493ACA74919BB7E9`) remained untouched throughout M04.
