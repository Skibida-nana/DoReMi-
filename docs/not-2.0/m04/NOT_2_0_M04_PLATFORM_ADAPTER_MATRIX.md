# NỐT 2.0 — M04 Platform Adapter Matrix

**Rust Commands:** `tauri-m04/src-tauri/src/m04.rs` | **TypeScript Contracts:** `tauri-m04/src/api/{contracts.ts, tauri-adapter.ts}`

## 1. Implemented M04 Domains (Typed Rust <-> TypeScript)
- **Library & Migration:** `m04_migrate_m00_clone`, `m04_query_tracks`, `m04_get_track`, `m04_remove_tracks`, `m04_upsert_metadata_override`
- **Collections:** `m04_list_albums`, `m04_get_album_detail`, `m04_list_artists`, `m04_get_artist_detail`, `m04_list_playlists`, `m04_get_playlist_detail`, `m04_create_playlist`, `m04_rename_playlist`, `m04_delete_playlist`, `m04_add_playlist_tracks`, `m04_remove_playlist_track`, `m04_reorder_playlist_tracks`
- **Favorites & History:** `m04_toggle_favorite`, `m04_list_favorites`, `m04_list_history`, `m04_record_history`
- **Scanner & Folders:** `m04_list_roots`, `m04_add_and_scan_root`, `m04_rescan_root`, `m04_remove_root`
- **Queue & Session:** `m04_get_queue_state`, `m04_set_queue`, `m04_play_next`, `m04_add_to_queue`, `m04_queue_next`, `m04_queue_previous`, `m04_queue_jump`, `m04_remove_queue_item`, `m04_reorder_queue`, `m04_clear_queue`, `m04_set_shuffle`, `m04_set_repeat`, `m04_save_session`, `m04_restore_session`
- **Backup & Identity:** `m04_create_backup`, `m04_restore_backup`, `m04_relink_track`, `m04_find_exact_copies`

## 2. Out-of-Scope Domains (M05 / Feature-Freeze)
- Host–Client LAN/WAN sync, Google Drive, and Year Recap remain unexposed/feature-frozen with no fake `any` or mock success stubs.
