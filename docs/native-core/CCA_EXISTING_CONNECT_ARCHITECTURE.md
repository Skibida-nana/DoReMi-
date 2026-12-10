# CCA-01 — Existing NỐT Connect Architecture Audit

**Workstream:** NRC-14 CCA (Connect Compatibility & Architecture Evaluation)  
**Baseline:** `feature/nrc-windows-native-core` (`ef3d4b3`) · FIX5-R2 Owner 22/22 PASS · `TAURI_CONNECT_IMPLEMENTATION_INCOMPLETE`  
**Audit Method:** Direct source-code inspection of `src/main/services/connect/*`, `src/main/ipc/register-ipc.ts`, `src/preload/index.ts`, `src/renderer/src/stores/connect-store*.ts`, `src/shared/contracts/connect-*.ts`, and `qa/experiments/nrc14-tauri/*`.

---

## 1. End-to-End Architecture Diagram (Electron Production Baseline)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ React Renderer (Shared: src/renderer/src/**)                                │
│  ServerPage.tsx / RemoteLibraryBrowser.tsx / AudioEngine                    │
│       │                                                                     │
│       ▼                                                                     │
│  ConnectStore (connect-store.ts + connect-store-core.ts)                    │
│  ConnectPlaybackLifecycle (leaf observer -> connectSetPlaybackContext)      │
│  remotePlaybackSourceAdapter (lossless-media://remote-track|remote-artwork) │
└───────┬───────────────────────────────────────────────┬─────────────────────┘
        │ window.losslessApi (47 methods + 2 events)    │ lossless-media://
        ▼                                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ Electron Preload (src/preload/index.ts)                                     │
│  ipcRenderer.invoke / ipcRenderer.on                                        │
└───────┬───────────────────────────────────────────────┬─────────────────────┘
        │                                               │
        ▼                                               ▼
┌─────────────────────────────────┐   ┌───────────────────────────────────────┐
│ Electron Main IPC               │   │ audio-protocol.ts                     │
│ src/main/ipc/register-ipc.ts    │   │ protocol.handle('lossless-media')     │
│ (ConnectWorkBarrier guarded)    │   │  -> remote-track / remote-artwork     │
└───────┬─────────────────────────┘   └─────────────────┬─────────────────────┘
        │                                               │
        ▼                                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ Connect Services (src/main/services/connect/* — 21 TypeScript modules)      │
│                                                                             │
│  HOST SIDE                              CLIENT SIDE                         │
│  ─────────                              ───────────                         │
│  ConnectHostService (2,624L)            ConnectClientService (4,640L)       │
│   ├─ LanDirectProvider (TLS 1.2+)        ├─ SmartConnectionManager (1,653L) │
│   ├─ LanDiscoveryService (mDNS 5353)     ├─ NetworkChangeMonitor            │
│   ├─ DeviceAuthService (1,440L, QR)      ├─ RemotePlaybackBuffer (4+2 MiB)  │
│   ├─ HostIdentityService (ECDSA P-256)   ├─ RemoteAlacStreamManager (WASM)  │
│   ├─ SharedFilesystemGuard (realpath)    ├─ FlacStreamSanitizer             │
│   ├─ ConnectAudioStreamingService        └─ ScopedHttpsAgentPool (SPKI pin) │
│   ├─ RemoteGatewayService (127.0.0.1)                                       │
│   ├─ TailscaleFunnelProvider (1,422L)   SHARED INFRASTRUCTURE               │
│   ├─ HostPowerManager (531L)             ├─ ConnectRepository (SQLite)      │
│   ├─ HostResourceSampler (262L)          ├─ ConnectSecretStorage (DPAPI)    │
│   └─ ResourceBudgetManager               └─ ConnectWorkBarrier              │
└───────┬───────────────────────────────────────────────┬─────────────────────┘
        │                                               │
        ▼                                               ▼
┌─────────────────────────────────┐   ┌───────────────────────────────────────┐
│ SQLite (better-sqlite3, WAL v10)│   │ Host Filesystem / Network             │
│  connect_host_config            │   │  TLS 1.2+ :48620 (LAN Direct)         │
│  connect_shared_sources         │   │  mDNS 224.0.0.251:5353 (_doremi._tcp) │
│  connect_authorized_devices     │   │  127.0.0.1 Gateway <- Tailscale Funnel│
│  connect_remembered_hosts       │   │  userData/connect/secrets.json        │
│  tracks, library_roots, lyrics  │   │  userData/connect/host-cert.json      │
└─────────────────────────────────┘   └───────────────────────────────────────┘
```

---

## 2. Authority & Security Boundaries

| Domain | Authority Owner (Electron) | Mechanism |
|---|---|---|
| **Host Lifecycle** | `ConnectHostService` | Serialized `transitionQueue`, states `STOPPED -> STARTING -> STANDBY -> ACTIVE -> STOPPING -> ERROR`. Zero sockets/timers when `STOPPED`. |
| **Cryptographic Identity** | `HostIdentityService` + `x509-cert.ts` | ECDSA P-256 self-signed X.509 certificate; `hostId` derived from SPKI SHA-256; private key stored in `ConnectSecretStorage`. |
| **Transport Security** | `LanDirectProvider` + `ConnectClientService` | TLS 1.2+ mandatory (`rejectUnauthorized: true` + `tls.checkServerIdentity` / SPKI SHA-256 pinning). Private LAN IP enforcement at TCP socket accept. |
| **Pairing & Auth** | `DeviceAuthService` | 12-char invite code (`INVITE_ALPHABET`), salted SHA-256 hashes, `timingSafeEqual`, per-IP rate limiting/lockout, replay nonce cache, QR payload `<= 2048` bytes. |
| **Credential Storage** | `ConnectSecretStorage` | `userData/connect/secrets.json` encrypted via Electron `safeStorage` (Windows DPAPI) in GUI or AES-256-GCM `file-fallback` in headless Node. |
| **Filesystem Access** | `SharedFilesystemGuard` | `fs.realpath` + `isNormalizedPathWithinRoot` against enabled `connect_shared_sources` + `TrackRepository.findById()`. Never exposes Host paths to Client. |
| **Remote HTTPS** | `RemoteGatewayService` + `TailscaleFunnelProvider` | Loopback-only (`127.0.0.1`) HTTP gateway with strict route allowlist; blocks enrollment/admin/diagnostics; requires explicit `confirmPublicExposure`. |
| **Data Ownership** | `ConnectRepository` + `TrackRepository` | Single `better-sqlite3` WAL connection in Electron Main (`migrations.ts` v10). |
| **Power & Resources** | `HostPowerManager` + `ResourceBudgetManager` + `HostResourceSampler` | `PowerPlatformAdapter` (`prevent-app-suspension`), bounded concurrent streams (`maxActiveClients=3`, `maxRequestsPerDevice=16`, `maxGlobalRequests=48`), consumer-driven metrics. |

---

## 3. Current Tauri Experimental Gap (`FIX5-R2`)

In `qa/experiments/nrc14-tauri/tauri-preload-shim.ts`:
- `connectGetHostSnapshot()` returns a static `STOPPED` placeholder with `lastError: 'NỐT Connect chưa hỗ trợ trên bản thực nghiệm Tauri PoC.'`.
- `connectGetClientSnapshot()` returns a static `disconnected` placeholder.
- `onConnectHostStateChanged` / `onConnectClientStateChanged` are `noopUnsub()`.
- All 45 mutating/query Connect methods (`connectStartHost`, `connectDiscoverHosts`, `connectEnrollWithHost`, `connectListRemoteTracks`, etc.) are **missing** from `tauri-preload-shim.ts`.
- `buildRemoteTrackMediaUrl` and `buildRemoteArtworkMediaUrl` in `src/shared/contracts/media-protocol.ts` still emit `lossless-media://` instead of `http://lossless-media.localhost/` under Tauri WebView2.
- `qa/experiments/nrc14-tauri/src-tauri/src/lib.rs` has no Connect commands and no `remote-track` / `remote-artwork` protocol handler.
