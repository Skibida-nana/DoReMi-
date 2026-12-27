# NỐT 2.0 — M04 Data Migration Map

## 1. Classification Rules
- **Direct Mapping:** Core Stable v13/v14 tables (`tracks`, `albums`, `artists`, `library_roots`, `library_exclusions`, `playlists`, `playlist_tracks`, `favorites`, `playback_history`, `playback_sessions`, `settings`, `track_metadata_overrides`, `track_lyrics`, `eq_profiles`, `uxr.remote_playlist_tracks.v1`, `uxr.remote_favorites.v1`, `client_installation_id`, Drive/Recap feature-freeze tables).
- **Transformed / Additive Derived Data (v15):**
  - `title_folded`, `artist_folded`, `album_folded`, `genre_folded` populated via `unicode-normalization` + `đ/Đ -> d` folding without modifying original display metadata.
  - `source_records` & `track_identities` initialized from existing `tracks.id`, `file_path`, and source context.
- **Sensitive / Auth Data:** Plaintext Host pairing tokens are NOT blindly promoted to active connected state; M05 will perform explicit re-verification/pairing.
- **Unknown / Frozen Fields:** Preserved untouched in SQLite columns/tables; never dropped because M04 UI does not render them.

## 2. Staged Migration Pipeline (`migration_service.rs`)
1. Verify source path is read-only and isolated from target.
2. Compute source SHA-256 pre-migration.
3. Copy via SQLite Online Backup API into `<target>.staging` (WAL-safe).
4. Apply additive v15 migration inside a single transaction.
5. Run `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, record counts, ID parity, playlist order, and favorites parity checks.
6. Atomically promote `.staging` to `library.db` only after all checks PASS; verify source SHA-256 unchanged.
