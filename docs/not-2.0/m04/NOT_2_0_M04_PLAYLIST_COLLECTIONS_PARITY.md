# NỐT 2.0 — M04 Playlist, Collections & Heritage Parity

**UI Components:** `tauri-m04/src/components/M04EditorialGallery.tsx`, `M04LibraryView.tsx`

## 1. Albums, Artists, Playlists, Favorites & History
- **Albums (`131` on M00):** 130 named albums + 1 normalized `NULL` album group, multi-disc track ordering preserved.
- **Artists (`107` on M00):** Accurate track & album counts per artist.
- **Playlists (`5` on M00, `93` tracks in `Chill`):** Create, rename, delete, add/remove tracks, atomic reorder, mixed local/remote source preservation (`uxr.remote_playlist_tracks.v1`, `uxr.remote_favorites.v1`).
- **Favorites (`3` on M00) & History:** Source-identity-aware favorites and duplicate-safe listening history recording.

## 2. Design Heritage Lock Verification
- `M04EditorialGallery.tsx` wires real SQLite playlists + Favorites + Library into the locked 7-card `HomeEditorialTypography` staggered layout (`YOUR MUSIC` / `YOUR WORLD`), replacing M03 mock arrays without altering protected card geometry.
- Verified across 10 real WebView2 screenshots (`docs/not-2.0/m04/screenshots/*.png`): **0 Sev0/Sev1 regressions**.
