# ECU_CLOUD_ARCHITECTURE.md — Google Drive Cloud Music Architecture

## 1. Secure Authentication (`ECU-13`)
- **`GoogleDriveAuthService` (`src/main/services/cloud/gdrive-auth-service.ts`):**
  - Ephemeral `127.0.0.1` HTTP loopback listener (single-request, auto-closes on callback/timeout) + PKCE `S256` + `state` CSRF token.
  - Token storage via Electron `safeStorage.encryptString()` (Windows DPAPI) stored in `userData/cloud-auth.enc` (or `app_preferences` encrypted blob). Never logged in plaintext, never committed to Git.
  - Proactive access-token refresh (`expires_at - 120s`) with single-flight mutex so concurrent stream/sync requests share one refresh call.
  - Revocation handling (`invalid_grant` → transitions source status to `revoked`, preserves local metadata/playlists, prompts reconnect).

## 2. Cloud Library & Metadata (`ECU-14`)
- **SQLite `v12` Additive Tables:** `cloud_accounts`, `cloud_folders`, `cloud_tracks` (keyed by `gdrive:<accountId>:<fileId>`, storing `md5_checksum`, `modified_time`, `head_revision_id`, `sync_status`), `cloud_cache_entries`.
- **Incremental Sync:** Initial recursive folder scan (`files.list` with `fields=nextPageToken,files(id,name,mimeType,size,parents,md5Checksum,modifiedTime,trashed)`) + `changes.list` delta sync using `startPageToken`.
- **Metadata/Artwork/Lyrics:** Bounded header range probe (`0..262143` bytes) via `music-metadata` (`ADR-061` reuse!) to extract tags + embedded artwork without downloading full FLAC files; check sibling `folder.jpg`/`cover.png` and `.lrc` sidecars in the same Drive folder.

## 3. Cloud Audio Streaming & Buffering (`ECU-15` & `ECU-16`)
- **Protocol Route:** `lossless-media://gdrive-track/<accountId>/<fileId>` in `src/main/services/audio-protocol.ts`.
- **Why NOT Blindly Reuse Remote HTTPS Adapter:** Connect Remote HTTPS assumes self-hosted `X-DoReMi-Source-Revision` and Tailscale `strip-prefix`; Google Drive uses OAuth `Bearer` tokens (which expire every 60 min mid-stream!), `etag`/`md5Checksum` versioning, and `429`/`403` rate limits.
- **Shared Primitives Reused:** Reuse `RemotePlaybackBuffer` adaptive read-ahead sizing (`1.5–4 MiB`) and `createUpstreamWebStream` multi-attempt recovery pattern, wrapped in `GoogleDriveStreamAdapter` that injects fresh `Authorization: Bearer` headers on each retry/Range request.
- **Two-Tier Disk Cache (`ECU-16`):**
  1. **Temporary Playback Cache:** Bounded LRU (`userData/cloud-cache/temp/`, default `512 MiB` configurable), partial byte-range or full-file chunks, invalidated on `md5Checksum` change.
  2. **Explicit Offline Downloads:** User-pinned tracks/albums (`userData/cloud-cache/offline/`), exempt from LRU eviction, surfaced under `Offline` filter.
- **Read-Only Guarantee:** Zero `DELETE`/`PATCH`/`POST` file mutations sent to Google Drive API.

## 4. Unified Library & Minimal UI (`ECU-17`)
- Extend `LibrarySourceId` in `src/shared/contracts/library-source.ts` with `` `gdrive:${string}` ``.
- Canonical track identity separates `canonical_track_id` from `source_track_id` (`local`, `connect:<hostId>`, `gdrive:<accountId>:<fileId>`) — no silent quality substitution.
- Minimal UI in `Settings → Nguồn nhạc (Music Sources) → Google Drive` (Connect, Account Info, Folder Picker/IDs, Sync Status, Cache Controls, Disconnect).
