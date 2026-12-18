# UNIFIED_SOURCE_HUB_SPEC.md — NỐT v1.2.0 UNIFIED-FIX4

## 1. Source Separation & Migration
- `uiStore` defaults `librarySourceId` to `'local'` (`'Máy tính này'`) instead of `'all'`.
- `LibraryService.importFiles()` excludes `cloud-cache` and configured `offlineStorageDir`.
- SQLite migration v13 deletes any accidentally indexed `gdrive://%` or `cloud-cache` rows from `tracks` while preserving user local music, playlists, favorites, and history.

## 2. Library Source Hub (`LibrarySourceHub.tsx`)
- Rendered near the Library header (`src/renderer/src/pages/LibraryPage.tsx`).
- Displays:
  - `Máy tính này` (`local`)
  - `Google Drive` (`gdrive` — always discoverable via `useLibrarySource`, with `Kết nối Google Drive` / `Kết nối lại` / scanning spinner / track count)
  - `NỐT Server` (`connect:<hostId>` with `LAN` / `HTTPS` / `Tunnel` transport tag)
  - `Tất cả nguồn` (`all`)
  - `Tải xuống` (opens `DownloadManagerModal` with active job badge) & `Thêm nguồn` (navigates to Settings).
- Shares authoritative state with Settings via `cloudStore` and `connectStore`.
