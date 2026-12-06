# CCA-02 — Connect Dependency & Portability Matrix

**Workstream:** NRC-14 CCA  
**Classification Legend:**
- **Class A:** Runtime-independent TypeScript (reusable unchanged)
- **Class B:** Node.js-dependent (`node:http`, `node:https`, `node:tls`, `node:dgram`, `node:crypto`, `node:fs`, `better-sqlite3`, `@mgz-dev/alac`)
- **Class C:** Electron-dependent (`electron` Main/app/powerSaveBlocker/powerMonitor/safeStorage/nativeImage)
- **Class D:** Rust-compatible Core
- **Class E:** Platform-specific (Windows DPAPI / Power / Network)
- **Class F:** Security-critical
- **Class G:** External dependency (`tailscale.exe`)

| Source File | Class | Electron Import? | Current Responsibility | Reuse Feasibility | Required Abstraction / Action | Migration Risk | Security Impact |
|---|---|---|---|---|---|---|---|
| `src/shared/contracts/connect-*.ts`, `src/shared/types/connect.ts` | **A** | No | Protocol constants, pairing payload parser, DTOs, URL builders | 100% Direct Reuse | Add `__TAURI_INTERNALS__` branch in `buildRemoteTrackMediaUrl` & `buildRemoteArtworkMediaUrl` | Low | High (strict UUID/URL validation) |
| `src/renderer/src/stores/connect-store*.ts`, `ServerPage.tsx`, `RemoteLibraryBrowser.tsx` | **A** | No | Connect UI & state management | 100% Direct Reuse | None if `window.losslessApi` contract is satisfied | Low | Medium |
| `src/main/services/connect/host-service.ts` | **B, F** | No | Host lifecycle, `/api/v1/*` HTTPS router, library/artwork/lyrics serving, Remote orchestration | 100% Reuse in Node Sidecar | Provide `TrackRepository` / `ArtworkService` / `LyricsService` adapters backed by Rust library bridge | Medium | Critical (auth, path safety, rate limit) |
| `src/main/services/connect/connect-client.ts` | **B, F** | No | Client lifecycle, TLS+SPKI pinning, enrollment, streaming, artwork/lyrics, warmup | 100% Reuse in Node Sidecar | Expose local authenticated HTTP media bridge for Tauri `lossless-media` protocol | Medium | Critical (SPKI pin, token, TLS) |
| `src/main/services/connect/device-auth-service.ts` | **B, F** | No | Invite codes, QR generation, salted token hashing, lockout, replay protection | 100% Direct Reuse | None | Low | Critical |
| `src/main/services/connect/host-identity-service.ts` + `x509-cert.ts` | **B, F** | No | ECDSA P-256 X.509 cert gen, SPKI SHA-256, cert/key verification | 100% Direct Reuse | None | Low | Critical |
| `src/main/services/connect/secret-storage.ts` | **B, C, E, F** | Dynamic (`process.versions.electron`) | Encrypted vault `secrets.json` | 100% Reuse | Already falls back to AES-256-GCM `file-fallback` when `!process.versions.electron`; optionally inject OS DPAPI adapter | Low | Critical |
| `src/main/services/connect/filesystem-guard.ts` | **B, F** | No | `fs.realpath` + root containment | 100% Reuse | Inject `findById` from library bridge | Low | Critical |
| `src/main/services/connect/audio-streaming-service.ts` | **B** | No | `GET`/`HEAD`/Range `206`/`416`, 64 KiB streaming | 100% Direct Reuse | None | Low | High |
| `src/main/services/connect/lan-direct-provider.ts` | **B, F** | No | TLS 1.2+ server, private-LAN socket filter | 100% Direct Reuse | None | Low | Critical |
| `src/main/services/connect/lan-discovery-service.ts` | **B** | No | mDNS `_doremi._tcp.local` UDP 5353 | 100% Direct Reuse | None | Low | Medium |
| `src/main/services/connect/remote-gateway-service.ts` | **B, F** | No | Loopback `127.0.0.1` HTTP gateway for Remote HTTPS | 100% Direct Reuse | None | Low | Critical |
| `src/main/services/connect/tailscale-funnel-provider.ts` + `tailscale-cli.ts` | **B, G** | No | `tailscale.exe` CLI & public HTTPS readiness | 100% Direct Reuse | None | Low | Critical |
| `src/main/services/connect/remote-trust.ts` | **B, F** | No | Signed `RemoteEndpointDescriptorV1` & identity proof | 100% Direct Reuse | None | Low | Critical |
| `src/main/services/connect/remote-playback-buffer.ts` | **A/B** | No | 4+2 MiB bounded range cache, revision validation | 100% Direct Reuse | None | Low | Medium |
| `src/main/services/connect/remote-alac-decoder.ts` | **B** | No | `@mgz-dev/alac` WASM remote range PCM decoder | 100% Direct Reuse | None | Low | Medium |
| `src/main/services/connect/smart-connection-manager.ts` + `network-monitor.ts` + `network-interfaces.ts` | **A/B** | No | LAN/Remote handover, hysteresis, backoff | 100% Direct Reuse | None | Low | High |
| `src/main/services/connect/host-power-manager.ts` | **B, C, E** | Yes (`import * as electronModule`) | Keep-awake & suspend/resume state machine | 100% Reuse via `PowerPlatformAdapter` | Already defines `PowerPlatformAdapter`! Provide Tauri/Node adapter | Low | Low |
| `src/main/services/connect/resource-sampler.ts` | **B, C, E** | Yes (`import * as electronModule`) | Consumer-driven Host resource breakdown | 100% Reuse | Already gracefully skips `app.getAppMetrics()` outside Electron; can merge Rust process-tree metrics | Low | Low |
| `src/main/services/connect/resource-budget.ts` + `connect-work-barrier.ts` | **A/B** | No | Stream concurrency limits & shutdown barrier | 100% Direct Reuse | None | Low | Medium |
| `src/main/services/connect/connect-repository.ts` | **B** | No | SQLite persistence for Connect tables | 100% Reuse | Own isolated `connect.db` in Tauri profile to avoid dual-writer contention with Rust `library.db` | Medium | High |

---

## 4. Data Ownership Summary

1. **Rust (`library.rs` + `rusqlite`)** remains the **sole writer** of Tauri's `library.db` (`tracks`, `library_roots`, `favorites`, `track_lyrics`, `exclusions`, `app_meta`) and `artwork_cache`.
2. **Node.js Connect Sidecar (`ConnectRepository` + `better-sqlite3`)** is the **sole owner** of `connect.db` (`connect_host_config`, `connect_shared_sources`, `connect_authorized_devices`, `connect_remembered_hosts`) and `connect/secrets.json` + `connect/host-cert.json`.
3. **Zero Dual-Writer SQLite Contention:** The Node Sidecar never opens `library.db` for writing; instead, it queries Rust over the private stdio RPC bridge for `tracks`, `library_roots`, `artwork`, and `lyrics`.
