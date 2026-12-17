# ECU-12 — Google Drive Feasibility & Architecture Report

- **Phase:** `ECU-12` (Google Drive Feasibility & Integration Preparation)
- **Status:** `COMPLETE_MOCK_VERIFIED_LIVE_PENDING_OWNER_AUTH`

## 1. Official Google Drive API v3 & OAuth Review
- **OAuth Flow:** Installed Desktop Application Authorization Code flow with **PKCE S256**, random `state`, and ephemeral localhost loopback redirect (`http://127.0.0.1:<port>/oauth2callback`). Embedded WebViews and deprecated OOB flows are strictly prohibited.
- **Scope Selection (`https://www.googleapis.com/auth/drive.readonly`):**
  - Chosen over `drive.file` because `drive.file` cannot read existing nested music folders uploaded externally by the user without per-file Picker selection.
  - **Honest Boundary Note:** Selecting specific music folders inside NỐT is an *application-level* indexing and media-resolution boundary; it does not cryptographically restrict a `drive.readonly` token to those folders.
- **Testing Mode Limitation:** In Google Cloud OAuth "Testing" status, external refresh tokens may expire after 7 days. `CloudAuthService` implements automatic `reauth_required` state detection and reauthorization regardless of publishing status.
- **Media Transport:** `GET https://www.googleapis.com/drive/v3/files/{fileId}?alt=media` with `Authorization: Bearer <token>` strictly inside the Electron Main process and HTTP `Range` support for seeking and bounded metadata inspection.

## 2. Cloud Source Identity & Isolation
- Track IDs use `gdrive:<accountId>:<fileId>` (see [cloud-drive.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/shared/contracts/cloud-drive.ts)).
- Cache entries are scoped by `(accountId, fileId, revisionId)` so renamed files preserve identity while replaced content invalidates stale cache.
- `MockGoogleDriveProvider` enables full deterministic testing of scanning, incremental `changes.list`, HTTP `200`/`206`/`401`/`416`/`429`, LRU cache eviction, and offline playback without live Google credentials.
