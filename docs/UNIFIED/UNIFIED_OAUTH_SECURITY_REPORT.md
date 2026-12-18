# UNIFIED_OAUTH_SECURITY_REPORT.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Credential & Scope Hygiene
- **Scope**: Strictly `https://www.googleapis.com/auth/drive.readonly` (read-only).
- **PKCE + Loopback**: OAuth 2.0 Authorization Code flow with S256 PKCE and ephemeral `127.0.0.1` loopback listener.
- **Token Storage**: Access and refresh tokens + imported OAuth client configs are encrypted at rest via Electron `safeStorage` (Windows DPAPI); plaintext token fallback is rejected when `safeStorage.isEncryptionAvailable()` is false.
- **No Committed Secrets**: Neither `NOT_GOOGLE_OAUTH_CLIENT_ID` nor any client secret is hardcoded or committed in source control.
