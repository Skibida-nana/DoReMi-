# NỐT 2.0 — M05 Rust Connect Architecture (`not-connect`)

## 1. Crate Structure (`native/crates/not-connect/`)
- `lib.rs`: Public exports (`ConnectHostServer`, `HostStatusDto`, `CatalogProvider`, `StorageCatalogProvider`, `InMemoryCatalogProvider`, `PairingMode`).
- `identity.rs`: Persistent Host UUID, ECDSA P-256 self-signed X.509 certificate with IP SANs (`127.0.0.1`, `10.0.2.2`, and detected LAN IPv4s), SPKI SHA-256 fingerprint, atomic `.json.tmp` persistence, `clientInstallationId` deduplication.
- `auth.rs`: Salted SHA-256 token verification, constant-time byte comparison, 60-second grace window for rotated tokens, fail-closed `403 DEVICE_REVOKED`, `EnrollmentRateLimiter` (`429` lockout after 5 bad invites/60s), and `is_private_or_loopback` LAN-only guard.
- `discovery.rs`: `mdns-sd` `_doremi._tcp.local.` advertiser + `local-ip-address` private IPv4 enumeration.
- `streaming.rs`: 64 KiB chunked async `tokio::fs::File` stream (`200`/`206`/`416`) with per-device `watch::Receiver<bool>` cancellation so `revoke_device` aborts live streams.
- `catalog.rs`: `StorageCatalogProvider` backed by `not_storage::connection::StorageDb` + 256-entry LRU caches for embedded artwork and `not_audio` waveform peaks.
- `server.rs`: `axum 0.8` + `tokio-rustls` TLS 1.2+ server, `ConcurrencyLimitLayer(64)`, `lan_only_middleware`, and graceful `watch` shutdown.

## 2. Tauri M05 Shell Integration (`tauri-m04/src-tauri/src/m05.rs`)
- `ConnectHostManager` manages `Option<ConnectHostServer>` lifecycle inside `AppRuntimeState` and exposes 9 `connect_host_*` Tauri commands mapped to `window.losslessApi.connect*` via `tauri-m04/src/api/tauri-connect-bridge.ts`.
- Zero Node.js sidecar, zero N-API linkage, zero blocking calls on the `not-windows-audio` realtime thread.
