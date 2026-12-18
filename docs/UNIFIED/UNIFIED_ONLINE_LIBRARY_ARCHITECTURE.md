# UNIFIED_ONLINE_LIBRARY_ARCHITECTURE.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Dedicated & Aggregate Library Views
- `src/renderer/src/pages/LibraryPage.tsx`:
  - Subscribed `LocalLibraryPage` to `useCloudDriveSnapshot().tracks` so `allTracks` and `allAlbums` `useMemo` hooks update reactively as Google Drive tracks are scanned or synced.
  - Added a contextual online source/transport badge (`data-testid="library-source-transport-badge"`) next to `LibrarySourcePicker` showing `Online · Google Drive`, `Online · LAN`, `Online · HTTPS`, or `Online · Tunnel`.
- Users can browse:
  - **Máy tính này** (`local`)
  - **Google Drive** (`gdrive`) as a dedicated online library source
  - **Connect Host** (`connect:<hostId>`)
  - **Tất cả nguồn** (`all`) for unified cross-source search and discovery without duplicate entries.
