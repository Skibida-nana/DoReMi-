# UNIFIED_OAUTH_SECURITY_FINAL_AUDIT.md — NỐT v1.2.0 (FAP-15)

## 1. Google OAuth & Credential Storage (`cloud-auth-service.ts`)
- **Flow**: OAuth 2.0 Authorization Code with S256 PKCE + ephemeral `127.0.0.1` loopback callback + `state` verification.
- **Scope**: Strictly `https://www.googleapis.com/auth/drive.readonly` (no write permissions).
- **Storage**: Tokens and OAuth client configs encrypted via Electron `safeStorage` (Windows DPAPI); fails closed if `safeStorage.isEncryptionAvailable()` is false.
- **Deployment Note**: Easy Connect falls back to `NOT_GOOGLE_OAUTH_CLIENT_ID` when configured at build/env time; unconfigured builds require importing OAuth Client JSON or provisioning a desktop OAuth client ID.

## 2. Electron Isolation, CSP & Remote Transport
- **Main-frame CSP (`src/main/index.ts`)**: `connect-src 'self' lossless-media:` narrowly authorizes local/cloud media protocol fetches for waveform/media without enabling `connect-src *`.
- **Context Isolation / Preload**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` preserved; IPC handlers validate inputs and frame origins.
- **LAN / Remote HTTPS / Tunnel**: TLS certificate pinning / fingerprint verification and authorization boundaries remain intact; Google refresh tokens are never transferred to paired devices.
