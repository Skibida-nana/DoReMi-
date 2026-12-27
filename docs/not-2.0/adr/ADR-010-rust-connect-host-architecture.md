# ADR-010: Pure-Rust `not-connect` Host Architecture & Tauri Integration

- **Status:** Accepted (M05)
- **Context:** NỐT 2.0 requires replacing the Node.js/Electron Host V2 server with a pure-Rust Host service compatible with the unmodified Android M01-R11 Kotlin/Media3 APK (`637f740`), while preserving WAN feature-freeze and M04-R20 UI parity.
- **Decision:** Implement `native/crates/not-connect` (`axum 0.8`, `tokio-rustls` ECDSA P-256 with IP SANs + SPKI SHA-256 pinning, `mdns-sd`, `StorageCatalogProvider` over `not-storage`, `not-audio` waveform peaks, chunked `200`/`206`/`416` streaming with per-device revocation abort) and bridge it into `tauri-m04` via `m05.rs` and `tauri-connect-bridge.ts`.
- **Consequences:** Zero Node.js sidecar, ~20 MB idle RSS, `39.41 MB/s` loopback streaming, and full wire compatibility with Android `NotConnectClient.kt`.
