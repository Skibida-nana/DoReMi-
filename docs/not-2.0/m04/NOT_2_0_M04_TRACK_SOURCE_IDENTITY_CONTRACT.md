# NỐT 2.0 — M04 Track & Source Identity Contract

**Module:** `native/crates/not-storage/src/identity.rs` | **Tests:** `m04_identity_metadata_scanner.rs` (2/2 PASS)

## 1. Identity Separation
- **Track Identity (`track_id`):** Stable UUID/persistent library record ID; never mutated on rename, move, relink, Host IP change, or rescan.
- **Source Identity (`source_id`, `source_kind`):** Distinguishes `local`, `windows_host`, and `remote_library`.
- **File Location (`file_path` / `uri`):** Mutable physical/endpoint reference resolved at playback time.
- **Content Fingerprint (`content_hash`):** Lazy, cancellable streaming SHA-256 stored in `track_identities` with `(file_size, mtime_ms)` staleness check.

## 2. Exact-Copy & Merge Restrictions
- `find_exact_copies` groups only tracks sharing a verified streaming SHA-256 `content_hash`.
- Different masters/editions (Live, Remaster, Radio Edit, Acoustic) with identical title/artist/album/duration are NEVER auto-merged.
- `relink_track` updates `file_path` and `source_id` while preserving `track_id`, playlist entries, favorites, and history.
- `resolve_track_source` resolves local file availability at playback time and preserves remote source records for M05 Host–Client integration.
