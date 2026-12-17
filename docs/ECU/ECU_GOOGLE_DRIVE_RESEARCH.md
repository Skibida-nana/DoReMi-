# ECU_GOOGLE_DRIVE_RESEARCH.md — Google Drive API v3 & OAuth 2.0 Research

- **Research Date:** `2026-12-16`
- **Primary Sources:** Official Google Identity OAuth 2.0 for Mobile & Desktop Apps (`developers.google.com/identity/protocols/oauth2/native-app`), Google Drive API v3 (`developers.google.com/drive/api/guides/about-sdk`), OAuth 2.0 Scopes & Verification (`support.google.com/cloud/answer/9110914`, `developers.google.com/identity/protocols/oauth2/scopes`).

## 1. OAuth 2.0 Flow for Windows Desktop (Electron)
- **Recommended Flow:** **Authorization Code Flow with PKCE (`S256`) + Loopback IP Redirect (`http://127.0.0.1:<ephemeralPort>/`)** via System Browser (`shell.openExternal`).
- **Banned Flows:** Embedded WebView (`BrowserWindow` login) is blocked by Google OAuth security policy. Out-of-band (`urn:ietf:wg:oauth:2.0:oob`) is deprecated.
- **Note on Android TV (`G:\NOT-Android`):** Existing `GoogleDriveDeviceAuthAdapter.kt` correctly notes `GDRIVE_DEVICE_FLOW_DOES_NOT_SUPPORT_DRIVE_READONLY` (OAuth Device Authorization Grant does not support `drive.readonly`). Windows Desktop uses System Browser + Loopback IP, which DOES support `drive.readonly`.

## 2. Permission Strategy (`drive.file` vs `drive.readonly`)
| Aspect | `https://www.googleapis.com/auth/drive.file` | `https://www.googleapis.com/auth/drive.readonly` |
|---|---|---|
| **Classification** | Non-sensitive | Restricted |
| **Access Scope** | Only files created by app or explicitly picked via **Google Picker** (web widget) | Read-only access to all files/folders in user's Drive |
| **Recursive Folder Scan** | **NO** — selecting a folder in Picker does not reliably grant recursive access to pre-existing descendant audio files in desktop apps | **YES** — `files.list` (`'folderId' in parents and trashed = false`) + `changes.list` |
| **Public Distribution** | Simple verification | Requires Google OAuth Verification + CASA security assessment |
| **Personal Use Feasibility** | High friction (no recursive existing music folder scan) | **Feasible & Recommended** for personal-use NỐT |

## 3. Refresh Token Expiration & Publishing Status (Critical Finding)
- **Testing Mode Limitation:** Apps left in **Testing** mode on Google Cloud OAuth Consent Screen have their **refresh tokens expire automatically after 7 days** for sensitive/restricted scopes (`drive.readonly`).
- **Personal-Use Solution (No Paid CASA Audit Required):** Switch OAuth Consent Screen Publishing Status from **Testing** to **In Production** in the Product Owner's personal Google Cloud Project without submitting for public verification. For the Product Owner's own Google account, refresh tokens remain long-lived (until revoked or 6 months unused), with only a one-time `"Google hasn't verified this app"` warning click-through during personal login.

## 4. Streaming, Incremental Sync & Quotas
- **Direct Streaming:** `GET https://www.googleapis.com/drive/v3/files/{fileId}?alt=media` supports standard HTTP `Range: bytes=start-end` → `HTTP 206 Partial Content` for seekable FLAC/ALAC/WAV streaming without transcoding.
- **Incremental Sync:** `changes.getStartPageToken` + `changes.list` tracks additions, renames, moves, modifications, and deletions without full re-scans.
- **Rate Limits & Quotas:** Google Drive API v3 uses quota units (~1,000,000 units/min/project, ~325,000 units/min/user). On `HTTP 429` or `403` (`userRateLimitExceeded`), apply **truncated exponential backoff with jitter**.

## 5. Required Product Owner GCP Setup (Before ECU-12)
1. Create/select a Google Cloud Project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable **Google Drive API**.
3. Configure **OAuth Consent Screen** (External, App Name: `NỐT`, Support Email, add `drive.readonly` scope) and set Publishing Status to **In Production** (do not submit for public verification for personal use).
4. Create **OAuth 2.0 Client ID** of type **Desktop app** (supports `http://127.0.0.1:<port>` loopback).
5. Provide `client_id` (and desktop `client_secret` if issued by GCP Desktop client) via local secure config/env — **never commit to Git**.
