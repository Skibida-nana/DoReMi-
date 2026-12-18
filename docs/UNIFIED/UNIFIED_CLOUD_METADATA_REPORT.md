# UNIFIED_CLOUD_METADATA_REPORT.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Embedded Artwork & Lyrics Extraction
- `src/main/services/cloud/cloud-library-service.ts`:
  - Removed `skipCovers: true` from `mm.parseBuffer(...)` and added MP4/ALAC tail range reads when `moov` resides at EOF.
  - Extracted embedded `common.picture[0]` and cached artwork binaries to `<userData>/cloud-cache/artwork/<accountId>_<fileId>.<ext>` (+ bounded in-memory map).
  - Extracted embedded lyrics (`common.lyrics` / `vorbis` `LYRICS` / `UNSYNCEDLYRICS`) and cached them to `<userData>/cloud-cache/lyrics/<accountId>_<fileId>.json`.

## 2. Folder Sidecar Covers & Lyrics
- During `scanAccountFolders`, indexed non-audio sidecar files in each Drive folder:
  - Cover images: `cover.*`, `folder.*`, `front.*`, `album.*`, `artwork.*` (`.jpg`, `.jpeg`, `.png`, `.webp`).
  - Lyrics files: `<audio-stem>.lrc`, `<audio-stem>.txt` (preferring `.lrc` over `.txt`, and sidecar over embedded).

## 3. Protocol & IPC Exposure
- `src/shared/contracts/media-protocol.ts`: Added `MEDIA_GDRIVE_ARTWORK_HOST = 'gdrive-artwork'` and `buildGdriveArtworkUrl(accountId, fileId)`.
- `src/main/services/cloud/cloud-media-service.ts` & `src/main/services/audio-protocol.ts`: Served `lossless-media://gdrive-artwork/<accountId>/<fileId>` with proper MIME type and fallback.
- `src/renderer/src/stores/cloud-store.ts`: Populated `artwork_url` and `artwork_thumb_url` via `buildGdriveArtworkUrl(...)`.
- `src/shared/contracts/channels.ts`, `src/shared/types/ipc.ts`, `src/preload/index.ts`, `src/main/ipc/register-ipc.ts`, `src/renderer/src/pages/NowPlayingPage.tsx`: Added `cloud:get-track-lyrics` -> `window.losslessApi.getCloudTrackLyrics(trackId)` and wired it into `NowPlayingPage.tsx`.
