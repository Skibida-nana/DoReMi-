# ADR-009: Rust Storage Layer (`not-storage`) & Single `QueueAuthority`

- **Status:** Accepted (`M04-R02` / `M04-R04` / `M04-R09`)
- **Date:** 2026-12-27

## Context
M03 established the native Rust audio engine (`not-audio` + `not-windows-audio`) and Tauri 2 desktop shell (`tauri-m03`), while library persistence remained in legacy Electron (`better-sqlite3` across 11 repositories) and React state. M04 requires full local library management, safe migration from Windows Stable v13/v14 SQLite databases, stable track/source identity for M05 Host–Client sync, and a single playback queue authority.

## Decision
1. **Pure-Rust `not-storage` Crate (`rusqlite 0.32` `bundled+backup`):** Consolidate SQLite connection lifecycle, schema migrations (v1..v15), repositories, Online Backup API migration/backup, `lofty 0.22` metadata extraction, incremental scanner, Vietnamese folded search, `QueueAuthority`, and `SessionStore` into `native/crates/not-storage`, eliminating `better-sqlite3` and Node.js from the Tauri runtime.
2. **Additive Schema v15 (`015_m04_stable_identity_and_search`):** Preserve v1..v14 tables and columns intact while adding `source_records`, `track_identities`, and indexed `title_folded`/`artist_folded`/`album_folded`/`genre_folded` columns for deterministic accent-insensitive Vietnamese search without altering original display tags.
3. **Single `QueueAuthority` Pipeline:** Rust `QueueAuthority` owns queue ordering, `PlayNext` LIFO insertion, Fisher–Yates shuffle, Repeat (`Off/Once/Twice/One/All`), and Search multi-track continuation, dispatching directly to `PlaybackEngine` on `TrackEnded`, SMTC Next/Prev, and Media Keys without duplicating player engines.
4. **Hard Profile Isolation (`guard.rs` + `isolation.rs`):** Canonical/symlink-safe path validation rejects `%APPDATA%\Lossless Player`, `%LOCALAPPDATA%\Lossless Player`, and `release\v1.2.0` with exit code `91` before any writable SQLite handle is opened.
