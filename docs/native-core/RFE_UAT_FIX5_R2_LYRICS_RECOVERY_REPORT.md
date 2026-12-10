# RFE-UAT-FIX5-R2 — Lyrics Recovery Report

- **Existing Library Preservation:**
  - `fix5-r2-library.db` seeds read-only from `fix5-r1` → `fix5` → `fix4` → `fix3` → `fix2` once (`seed_completed`), preserving Track IDs, exclusions, playlists, favorites, and artwork.
- **Non-Destructive Recovery:**
  - Previously imported tracks with missing `track_lyrics` rows automatically recover Embedded Lyrics on first `lyrics_get` (`resolve_track_lyrics` checks `embedded_opt.is_none() || cached_mtime != cur_mtime`).
  - `rescan_library` invalidates `embedded_mtime_ms = NULL` for tracks without `custom_content`, triggering clean re-extraction without deleting or duplicating tracks or resurrecting excluded tracks.
  - Sidecar `.lrc` additions, edits, and deletions take effect immediately on `lyrics_get` without requiring Library re-import.
