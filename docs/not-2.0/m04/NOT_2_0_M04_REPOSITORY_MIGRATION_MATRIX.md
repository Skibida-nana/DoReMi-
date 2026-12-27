# NỐT 2.0 — M04 Repository Migration Matrix

| Legacy Electron Repository (`src/main/database/`) | Tables Owned | Rust `not-storage` Implementation | Parity & Atomicity |
|---|---|---|---|
| `track-repository.ts` | `tracks`, `track_identities`, `source_records` | `repositories.rs` (`list_tracks`, `get_track`, `remove_tracks_from_library`) + `search.rs` | Deterministic pagination, NULL album normalization, non-destructive remove |
| `library-root-repository.ts` | `library_roots`, `library_root_status` | `scanner.rs` (`add_library_root`, `scan_root_incremental`, `remove_library_root`) | Offline root marked `source_unavailable` without mass track deletion |
| `exclusion-repository.ts` | `library_exclusions` | `scanner.rs` | Preserves fingerprint exclusions across rescans |
| `metadata-override-repository.ts` | `track_metadata_overrides` | `repositories.rs` (`upsert_metadata_override`) + `scanner.rs` | User overrides preserved across incremental rescans |
| `playlist-repository.ts` | `playlists`, `playlist_tracks` | `repositories.rs` (`create/rename/delete_playlist`, `add/remove/reorder_playlist_tracks`) | Atomic SQLite transaction for reorder/insert/remove; preserves `uxr.remote_*` |
| `favorites` / `playback_history` | `favorites`, `playback_history` | `repositories.rs` (`toggle_favorite`, `list_favorites`, `record_playback_history`, `list_history`) | Duplicate-event safe history recording + source identity preserved |
| `lyrics-repository.ts` | `track_lyrics` | `metadata.rs` + `repositories.rs` | Embedded/sidecar LRC preserved |
| `artwork-repository.ts` | `artwork_cache` / blobs | `metadata.rs` | Bounded `<=8 MiB` decode/cache |
| `sessions` / `session-restore-service.ts` | `playback_sessions`, `queue_items`, `settings` | `session.rs` (`save_session`, `restore_session`) + `queue.rs` | Atomic session save/restore; non-auto-playing startup |
| `backup-safety.ts` | All 25 tables | `backup.rs` (`create_backup`, `restore_backup`, `verify_backup`) | SQLite Online Backup API + `integrity_check` + `foreign_key_check` |
| `migrations.ts` | `schema_migrations`, all tables | `migrations.rs` | Exact v1..v14 parity + additive v15 |
