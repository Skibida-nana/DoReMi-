# NỐT 2.0 M02 — Pure-Rust Host–Client & Android Compatibility Report (M02-R06)

- **Rust Networking Stack Selected:** `tokio 1.55` + `axum 0.8` + `tokio-rustls 0.26` (`rustls 0.23` ring) + `rcgen 0.13` + `mdns-sd 0.13`.
- **Why This Stack (Alternatives Evaluated):**
  - `axum` + `hyper 1` + `tokio`: minimal boilerplate, native tower timeouts, zero framework lock-in, optimal Rust async ecosystem support (preferred over heavier `actix-web`).
  - `rustls` + `rcgen`: 100% pure-Rust TLS 1.2+ and ECDSA P-256 self-signed X.509 certificate generation (`doremi.local` SAN + exact DER SPKI SHA-256), eliminating OpenSSL Windows C build/DLL headaches.
  - `mdns-sd`: pure-Rust multicast DNS responder for `_doremi._tcp.local.` with clean shutdown.
- **Scope Safety:** LAN / loopback private IP filter enforced BEFORE TLS handshake (`is_private_or_loopback`); **zero WAN, zero public tunnel, zero firewall modification**.
- **Android Client Tested:** **Unmodified** real Android M01-R11 APK (`qa/packaged/not-2.0-m01-reference/android/not-android-m01-reference-debug.apk`, commit `637f740`, SHA-256 `B6AF6DA7...4F429`) running on Android Emulator `NOT_Phone_QA` (API 35). **Zero mock Android client used.**
- **Raw Evidence:** `docs/not-2.0/m02/logs/m02-r06-android-rust-host-e2e.json` & `docs/not-2.0/m02/logs/m02-r05-r06-tauri-rust-tests.log`.

## 1. Live Android M01-R11 APK ↔ Packaged `not-2-m02-poc.exe` Verification Results (`10/10 PASS`)

| # | Scenario | Live Observed Evidence | Status |
|---|---|---|---|
| 1 | **Invalid Credential / Invite Rejection** | `connectEnrollWithHost` with `WRONG-CODE-9999` rejected (`401`: `Invalid or already used invite code`) | **PASS** |
| 2 | **Real TLS 1.2 + SPKI Pairing** | Kotlin `NotConnectClient.kt` verified ECDSA P-256 cert (`doremi.local` SAN, SPKI `A26F-47A4-5FF4-FFCF`) and paired (`status: "connected"`, `transport: "lan-direct"`) | **PASS** |
| 3 | **Catalog Load** | `connectListRemoteTracks` returned all `5` lossless fixtures (`FLAC 16/44.1`, `ALAC 16/44.1`, `FLAC 24/96`, `FLAC 24/192`, `WAV 16/44.1`) | **PASS** |
| 4 | **FLAC Streaming (Android Media3)** | `NotPlaybackService` streamed `11111111-...-1101` (`isPlaying: true`, `positionMs: 1429`, Rust audit `GET /api/v1/stream/... -> 200`) | **PASS** |
| 5 | **HTTP Range & Seek (Android Media3)** | `seekTo(2100)` succeeded (`observedPositionMs: 2736`); ALAC open triggered real `Range: bytes=44-` → `HTTP 206 Partial Content` in Rust Host audit log | **PASS** |
| 6 | **ALAC Streaming (Android Media3)** | `nextTrack()` switched to `11111111-...-1102` (`isPlaying: true`, `positionMs: 1417`) | **PASS** |
| 7 | **Host Restart (Identity Persistence)** | Stopped & restarted packaged `not-2-m02-poc.exe` on same isolated data dir → identical `hostId` (`a26f47a4-...`) & SPKI fingerprint | **PASS** |
| 8 | **Silent Reconnect (No Re-Pair)** | `connectManualReconnect()` returned `status: "connected"` and loaded `5` tracks using persisted token (zero re-enrollment) | **PASS** |
| 9 | **Fail-Closed Device Revocation** | `REVOKE:<deviceId>` immediately blocked Android catalog request (`AndroidBridgeClientError: INVALID_CREDENTIALS`); Rust audit logged `HTTP 403` (`ACCESS_REVOKED`) | **PASS** |
| 10 | **Rust Wire Integration Test (Range + Keep-Alive Teardown + Timeout)** | Verified `206` `fLaC` bytes, `401` unauth, `403 ACCESS_REVOKED` on both catalog & `/stream/*`, 128-bin pure-Rust waveform, and immediate keep-alive socket abort on `stop()` | **PASS** |

## 2. Wire Compatibility Matrix & Gaps Discovered for M05

| Endpoint / Feature | M02 Rust Host POC | Android M01-R11 (`637f740`) Compatibility | M05 Full Migration Action |
|---|---|---|---|
| `GET /api/v1/capabilities` | Implemented (`apiVersion: 2`) | **100% Compatible** | Preserve exact DTO & `remoteAccess: false` gate |
| `POST /api/v1/enrollment/requests` | Auto-approve single-use + nonce replay + `clientInstallationId` dedup | **100% Compatible** | Add manual approval `202 pending` + `GET .../requests/:id?pollToken=` + 429 lockout |
| `GET /api/v1/library/{summary,tracks,albums,artists}` | Implemented with paging & search | **100% Compatible** | Wire to M04 `not-storage` SQLite shared sources |
| `GET /api/v1/library/tracks/:id/waveform` | Pure Rust `not-windows-audio` (0 FFmpeg) | **100% Compatible** | Add 256-entry / 8 MiB LRU cache matching M01 `3d67fcd` |
| `GET /api/v1/library/tracks/:id/lyrics` | Implemented | **Minor Schema Alias Needed** | Emit both `rawContent`/`timedLines` (Electron schema) and normalized fields |
| `GET\|HEAD /api/v1/stream/:trackId` | `200`/`206` Range, `ETag`, `X-DoReMi-*` headers | **100% Compatible** *(Note: `MainActivity.kt:511` checks `https://` scheme in `playQueue`, while `NotPlaybackService` accepts both `https://` & `doremi-connect://`)* | Add streaming chunked `ReaderStream` (avoid full-range Vec alloc for large 24/192 files >100 MB) & active-stream kill on revoke |
| `POST /api/v1/playback/{shuffle,recommendations,session}` | Implemented (`remote::<hostId>::<id>`) | **100% Compatible** | Add SQLite history/genre weighting & concurrency guard |
| `POST /api/v1/auth/{disconnect,rotate-token}` & `/remote/provision` | Implemented (`remoteAccessEnabled: false`) | **100% Compatible** | Add 60s token rotation grace window + DPAPI key encryption |
| mDNS `_doremi._tcp.local.` & DHCP Refresh | `mdns-sd` registered on LAN IPv4 | **Emulator NAT Limitation** *(physical Wi-Fi mDNS & DHCP swap pending Honor X9e Pro UAT)* | Add Windows interface change watcher (`STG0-04` parity) |

## 3. Resource Footprint Advantage
Packaged `not-2-m02-poc.exe --headless-host` ran the complete TLS 1.2 + Axum + mDNS Host using **`3.27 MiB` Private Memory (`13.13 MiB` WS, `1` process)** — compared to **`34.72–72.88 MiB`** for the legacy NRC-14 Node.js Connect Sidecar.
