# UNIFIED_EASY_CONNECT_ARCHITECTURE.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Easy Google Connect + Folder URL Parsing
- **OAuth Client Resolution (`src/main/services/cloud/cloud-auth-service.ts`)**:
  - `getClientConfig()` first checks the user's encrypted custom OAuth Client JSON (`safeStorage`), then falls back to optional build/environment-configured `NOT_GOOGLE_OAUTH_CLIENT_ID` (+ optional `NOT_GOOGLE_OAUTH_CLIENT_SECRET`) when provided, eliminating mandatory manual JSON setup for builds provisioned with an app-level public Desktop OAuth client.
  - Manual OAuth Client JSON import (`gdrive-import-oauth-btn`) remains preserved for self-hosted/custom Google Cloud credentials.
- **Simplified Folder Selection (`src/shared/contracts/cloud-drive.ts`, `src/renderer/src/components/cloud/GoogleDriveSettingsSection.tsx`)**:
  - `parseGoogleDriveFolderInput()` accepts full Google Drive folder URLs (`https://drive.google.com/drive/folders/<id>`, `/u/0/folders/<id>`, `?id=<id>`), `root`, or raw Folder IDs.
