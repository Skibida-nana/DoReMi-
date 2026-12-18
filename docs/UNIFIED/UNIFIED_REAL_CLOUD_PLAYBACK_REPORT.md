# UNIFIED_REAL_CLOUD_PLAYBACK_REPORT.md — NỐT v1.2.0 UNIFIED-FIX4

## 1. Playability & Routing Chain
- `uiStore.isTrackIdPlayable(trackId)` and `player-store.ts` `verifyTrack` delegate `gdrive:*` tracks to `cloudStore.isTrackPlayable(trackId)`:
  - Connected / refreshing account + `available` track -> `playable: true`.
  - Offline / `network_unavailable` / `reauth_required` with `isPinnedOffline === true` (and account not `disconnected`) -> `playable: true`.
  - Disconnected / missing / unauthorized without offline copy -> `playable: false` with specific reason.
- `uiStore.playTrack(trackId, context)` routes `gdrive:*` tracks into `playbackQueueController` with source-scoped context (`gdrive` or `all`) and invokes `playerActions.playQueueEntry(entry)`.
- `AudioEngine` skips `nativeAdapter` for `parseGdriveTrackId(track.id)` and streams byte-exact audio over `lossless-media://gdrive-track/<accountId>/<fileId>`.

## 2. Cloud Media Transport & Diagnostics
- `CloudMediaService.resolveMediaHttpResponse()` serves complete cached/offline files with HTTP 200/206 (`X-NOT-Cloud-Source: offline | cache`), or streams from `RealGoogleDriveProvider.fetchMediaRange` with bounded retry/backoff and `try/catch` 503 network-failure handling.
- Records sanitized `CloudPlaybackDiagnosticEntry` items (max 80, zero OAuth tokens or secrets) exposed via `cloud:get-diagnostics`.

## 3. Native Rust Audio Path Audit
- Google Drive tracks bypass `nativeAdapter` and stream via Chromium/WebAudio `lossless-media://gdrive-track/...` with HTTP 206 byte ranges and zero transcoding.
- Limitation: WASAPI Exclusive / Native Rust direct output applies to local files; cloud streaming/offline cache uses WebAudio/Chromium pipeline without altering source bytes.

## 4. Verification Scope
- Automated tests verify `cloud_cache_entries` offline HTTP 206 serving, sanitized diagnostics, `uiStore` routing, and `verifyTrack`.
- Live Google Drive streaming against a real user account remains **NOT_RUN** in the agent sandbox (no user Google OAuth credentials in headless verification) and is required in Physical UAT-R13.
