# NỐT 2.0 — M04 Storage Architecture (`not-storage`)

**Gate Scope:** `M04-R02` | **Crate:** `native/crates/not-storage` (`rlib`)

## 1. Layered Architecture
```text
React / TypeScript (tauri-m04/src)
        ↓  Tauri Typed Commands (src-tauri/src/m04.rs)
Library / Queue / Session Domain
        ↓  not-storage Service Facade
SQLite Repositories (rusqlite 0.32 bundled+backup)
        ↓  WAL + foreign_keys=ON + busy_timeout(5000ms)
Isolated SQLite Database (library.db)
```

## 2. Core Modules
- `guard.rs`: Canonical/symlink-safe `assert_storage_path_isolated` blocking production Electron directories (`%APPDATA%\Lossless Player`, `%LOCALAPPDATA%\Lossless Player`, `release\v1.2.0`).
- `connection.rs`: `StorageDb` managing `WAL`, `foreign_keys = ON`, `busy_timeout(5000)`, Online Backup API, and atomic Windows staging replacement (`replace_with_migrated_source`).
- `migrations.rs`: Exact v1..v14 parity plus additive v15 (`015_m04_stable_identity_and_search`).
- `migration_service.rs`: Read-only source SHA-256 verification + Online Backup `.staging` + full 25-table/ID/playlist-order/favorites parity validation.
- `identity.rs`: Streaming SHA-256 content hashing, exact-copy detection, relink, and source resolution contracts.
- `metadata.rs`: `lofty 0.22` + `not-audio::LocalDecoder` fallback across all 7 protected codecs, ReplayGain, embedded lyrics, bounded `<=8 MiB` artwork cache.
- `scanner.rs`: Incremental `(size, mtime_ms)` diff, `library_exclusions` fingerprint skip, user override preservation, offline root protection.
- `search.rs`, `repositories.rs`, `queue.rs`, `session.rs`, `backup.rs`.

## 3. Audio Realtime Isolation
- SQLite operations execute in `tauri-m04` command handlers / storage locks and never run on WASAPI realtime audio callback threads.
- `better-sqlite3` and Node.js are completely absent from `not-2-m04-library.exe`.
