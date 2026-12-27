# NỐT 2.0 — M04 Library Scanner Report

**Module:** `native/crates/not-storage/src/scanner.rs` | **Walk:** `walkdir 2`

## 1. Incremental Scan Semantics
- Compares `(file_size, mtime_ms)` against existing SQLite records: unchanged files skip full metadata re-parsing.
- Honors `library_exclusions` fingerprint entries and `track_metadata_overrides` across rescans.
- Supports cancellation via atomic cancellation token without leaving partial corrupt state.
- Batches SQLite writes inside transactions so audio playback threads are never starved.

## 2. Offline & Destructive Action Protections
- When a root directory is disconnected/unavailable (external drive unplugged, permission denied), the root is marked `source_unavailable` rather than mass-deleting tracks.
- `remove_tracks_from_library` removes database references only and NEVER deletes original user audio files on disk.
