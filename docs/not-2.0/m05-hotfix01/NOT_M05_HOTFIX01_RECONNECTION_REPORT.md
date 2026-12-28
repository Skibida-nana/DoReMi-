# NỐT 2.0 — M05-HOTFIX-01 Android Reconnection Report

## 1. Android Native Client (`NotConnectClient.kt`, `NotPlaybackService.kt`)
- `executeWithFailover()` now:
  - Checks `networkAvailable()` upfront (`NETWORK_UNAVAILABLE` when offline).
  - Enables `rediscoverHostOnLanByIdentity(host, force = true)` for **both** `selectionMode == "auto"` and `selectionMode == "lan-direct"`.
  - Never swallows `PinMismatch`, `SSLException`, or `Failure` (`DEVICE_REVOKED`, `AUTHENTICATION_EXPIRED`) into `HOST_UNREACHABLE`.
- `readHostJson()` and `pinnedJsonRequest()` parse both top-level `code`/`message` and nested `error.code`/`error.message`, distinguishing `403 DEVICE_REVOKED` from `401 AUTHENTICATION_EXPIRED`.
- `NotPlaybackService.kt` (`ConnectAwareDataSource.open()`) performs single-flight LAN rediscovery + 1 retry with preserved `Range` header on non-TLS `IOException` during active playback (`NET-04`).
- `createPinnedHostnameVerifier` and `probeHost` retain strict `checkValidity()` + SPKI SHA-256 verification while accepting `doremi.local`, `not-host.local`, or matching SAN IP/hostname.

## 2. TypeScript State Machine (`android-api-shim.ts`, `connect-store.ts`, `connect-state-machine.ts`)
- Maps `DEVICE_REVOKED` -> `AUTH_REVOKED` (clears active host & sets `explicitlyDisconnected` so revoked devices never auto-re-enroll).
- Maps `PIN_MISMATCH`/`TLS_ERROR` -> `CERTIFICATE_ERROR`, `NETWORK_UNAVAILABLE` -> `NETWORK_UNAVAILABLE`, `AUTHENTICATION_EXPIRED` -> `AUTHENTICATION_EXPIRED`.
- `connect-store.ts` adds a single-flight `refreshInFlight` + `600 ms` debounce guard around `onNetworkChanged`, browser `online`/`offline`, and 20s heartbeat to prevent retry storms.
