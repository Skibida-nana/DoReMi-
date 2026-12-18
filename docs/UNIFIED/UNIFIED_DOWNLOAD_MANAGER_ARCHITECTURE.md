# UNIFIED_DOWNLOAD_MANAGER_ARCHITECTURE.md — NỐT v1.2.0 UNIFIED-FIX4

## 1. Two Distinct Download Modes
1. **Managed Offline (`Tải để nghe offline`, `mode: 'offline'`)**:
   - Streams bytes to `<offlineStorageDir>/<accountId>/offline/<fileId>-<rev>.bin.<job>.part`, verifies byte length + MD5 checksum, atomically finalizes (`EXDEV`-safe `copyFile + unlink`), and registers in `cloud_cache_entries` (`is_pinned_offline = 1`).
   - Preserves `sourceId: 'gdrive'` — never imported into Local Library.
2. **Original File Export (`Tải file nhạc gốc`, `mode: 'export'`)**:
   - Streams bytes to user-selected folder, sanitizes filename (`sanitizeExportFilename`, Windows reserved names), handles collisions (`rename` / `skip` / `replace`), and never registers in `cloud_cache_entries`.
   - Imports into Local Library ONLY when `importToLocal: true` is explicitly selected.

## 2. State Machine, Persistence & Storage Migration
- SQLite v13 (`cloud_download_jobs`) persists `queued | resolving | downloading | paused | verifying | completed | failed | cancelled | removing | removed`.
- Startup recovery marks interrupted in-flight jobs as `failed` and cleans up `.part` files.
- `CloudCacheService.removeOfflineTrack()` catches `EBUSY`/`EPERM`/`EACCES` on Windows so DB and disk never diverge.
- `CloudDriveManager.migrateOfflineStorage(targetDir)` validates free disk space (`fs.statfsSync`), copies & verifies all pinned offline files, updates `cloud_cache_entries.local_path` in a transaction, and removes old files only after verification (rolling back on error).
