# NỐT 2.0 — M04 to M05 Handoff

## 1. Ready Foundations for M05 (Host–Client Migration)
- **Stable Track & Source Identity (`identity.rs` / `source_records` / `track_identities`):** `track_id`, `source_id`, `source_kind` (`local` / `windows_host` / `remote_library`), lazy SHA-256 `content_hash`, and `resolve_track_source` are ready for LAN/Host endpoint resolution.
- **Preserved Remote Records:** `uxr.remote_playlist_tracks.v1` and `uxr.remote_favorites.v1` are preserved intact across v15 migration.
- **Single `QueueAuthority`:** `tauri-m04/src-tauri/src/m04.rs` centralizes queue & playback intent so M05 can plug remote source resolution into `QueueAuthority` without duplicating audio engines.

## 2. Explicit M05 Scope Boundaries (Deferred by Design)
- Host HTTP/WebSocket server, mDNS discovery, QR pairing, WAN/Drive/Recap remain frozen/unimplemented in M04.
- Plaintext pairing tokens were not auto-promoted as connected sessions; M05 must implement explicit Rust Host pairing & authorization.
- Packaged reference `qa/packaged/not-2.0-m04-library-reference/` must remain untouched during M05.
