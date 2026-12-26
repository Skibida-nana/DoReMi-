# ADR-004: Pure-Rust Host–Client LAN Protocol & Android Compatibility

- **Status:** Accepted (M02 Live Android E2E Verified)
- **Date:** 2026-12-26
- **Gate:** G02

## 1. Context
In the legacy NRC-14 Tauri experiment (`qa/experiments/nrc14-tauri`), NỐT Connect relied on a bundled `node.exe` + `connect-sidecar.cjs` (~644 KB JS + ~60 MiB Node process) which caused Tauri RAM (`299–582 MiB`) to exceed Electron. NỐT 2.0 eliminates Node.js entirely by rewriting the Windows Host LAN service in pure Rust while maintaining wire compatibility with the unmodified Android M01-R11 APK (`637f740`).

## 2. Alternatives Considered
1. **Pure Rust: `tokio` + `axum 0.8` + `tokio-rustls` (`rustls 0.23` ring) + `rcgen 0.13` + `mdns-sd 0.13`** *(Chosen)* — zero Node/OpenSSL runtime, compiles statically into the single Tauri executable, enforces LAN-only peer IP filtering before TLS handshake.
2. **Node.js Connect Sidecar** — rejected based on NRC-14 CCA evidence (extra 35–73 MiB RAM + Node executable footprint).
3. **`actix-web` + `openssl`** — rejected; OpenSSL adds Windows C build/DLL complexity compared to pure-Rust `rustls` + `rcgen`.

## 3. Evidence
- **Unit/Integration Wire Test (`host_poc::tests::full_rust_host_wire_protocol_pairing_range_seek_restart_and_revoke` — PASS):** Verified ECDSA P-256 X.509 cert (`doremi.local` SAN), SPKI SHA-256 fingerprint, `doremi-pair` v1 payload, `401 AUTH_FAILED`, `206 Partial Content` FLAC & ALAC streaming, pure-Rust 128-bin waveform (zero FFmpeg), Host restart preserving identity/tokens, active keep-alive socket teardown on stop, and immediate fail-closed `403 ACCESS_REVOKED`.
- **Live Unmodified Android M01-R11 APK (`637f740`) ↔ Packaged `not-2-m02-poc.exe` on `NOT_Phone_QA` (`m02-r06-android-rust-host-e2e.json` — PASS):**
  - Invalid invite rejected (`401`).
  - Real Kotlin `NotConnectClient.kt` TLS 1.2 + SPKI SHA-256 pairing (`status: "connected"`, `transport: "lan-direct"`).
  - Catalog load (`5` lossless fixtures: FLAC 16/44.1, ALAC 16/44.1, FLAC 24/96, FLAC 24/192, WAV 16/44.1).
  - Real Android Media3 FLAC streaming (`isPlaying: true, positionMs: 1429`), HTTP Range Seek (`2100ms → 2736ms`), and ALAC streaming (`isPlaying: true, positionMs: 1417`, `Range: bytes=44-` → `206`).
  - Packaged Rust Host restart + silent reconnect (`sameHostId: true, sameFingerprint: true`, catalog reloaded without re-pair).
  - Immediate fail-closed device revoke (`HTTP 403` in Rust Host audit log, Android blocked with `INVALID_CREDENTIALS`).
- **Headless Pure-Rust Host Footprint:** Runs inside the single Tauri exe with zero `node.exe` and minimal private RAM (see `NOT_2_0_M02_BENCHMARK_COMPARISON.csv`).

## 4. Decision
Implement Windows Connect Host & Client networking in pure Rust using `tokio` + `axum` + `tokio-rustls` + `rcgen` + `mdns-sd`, preserving the `/api/v1/*` wire contract (`apiVersion: 2`) and `doremi-pair` v1 pairing protocol.

## 5. Rationale
Eliminates Node sidecar memory/packaging overhead while achieving **zero-modification compatibility** with existing Android M01-R11 (`637f740`) clients.

## 6. Consequences
- **Positive:** Eliminates Node runtime, pure-Rust waveform endpoint eliminates FFmpeg dependency on Host, explicit per-connection shutdown eliminates keep-alive leaks after stop/revoke.
- **Wire Nuance Documented:** `MainActivity.kt:511` (`resolveQueueTracks`) validates `https://` URLs via `connectClient.findHostForUrl()`, while `NotPlaybackService.kt:224` supports both `https://` and `doremi-connect://`. Lyrics JSON should emit both `timedLines`/`rawContent` (Electron v1/v2 schema) alongside clean fields in M05.

## 7. Migration Path (M05)
Port remaining Host V2 features into `not-connect`: manual approval enrollment poll (`GET /enrollment/requests/:id`), rate limiting & lockout counters (`429`), SQLite-backed device/shared-source persistence, Windows DPAPI key wrapping, LAN DHCP interface refresh (`STG0-04`), and Rust Connect Client (Windows-to-Windows LAN). Keep WAN Gateway (`remoteInternet`) gated off until post-M09 Owner approval.

## 8. Risks
- **Physical Wi-Fi mDNS & DHCP Swap:** Emulator NAT (`10.0.2.2` / `adb reverse`) cannot verify physical multicast mDNS across real home routers; requires physical Honor X9e Pro verification in M05/M08.
- **Rustls Post-Quantum Deprecation Warning:** `rustls::crypto::ring::default_provider()` emitted a deprecation note; update to `builder_with_provider()` cleanly in M05.

## 9. Rollback Strategy
Windows Stable `v1.2.0` Electron Host and Android M01-R11 (`637f740`) remain completely isolated and functional.

## 10. Acceptance Criteria (M05)
- Full wire parity across Windows↔Android Matrix A/B/C, physical Honor X9e Pro mDNS + QR camera + DHCP IP swap + 2h soak PASS, zero WAN exposure when feature-frozen.
