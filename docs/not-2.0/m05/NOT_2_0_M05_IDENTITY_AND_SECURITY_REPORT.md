# NỐT 2.0 — M05 Identity & Security Report

## 1. Persistent Host & Client Identity
- **Host Identity:** Stored at `<isolated_profile>/config/host-identity.json` with persistent `hostId` (UUID v4), `certPem`, `keyPem`, `fingerprintSha256` (ECDSA P-256 SPKI SHA-256), and `shortFingerprint`. Survives Host restarts without changing `hostId` or `spkiSha256` (verified in `not-connect-tests.log` and `m05-emulator-e2e.json`).
- **IP SAN Fix:** During Emulator E2E, `NotConnectClient.kt`'s `HttpsURLConnection` rejected `127.0.0.1` because the initial cert lacked IP SANs. Added `SanType::IpAddress` for `127.0.0.1`, `10.0.2.2`, and all detected LAN IPv4 addresses in `identity.rs`.
- **Client Identity & Zero-Duplicate Policy:** Clients are deduplicated by `clientInstallationId` (`issue_or_update_device`). IP addresses are never used as persistent device identity. Re-pairing or Host restart preserves `deviceCountAfterRestart: 1` (verified in `m05-emulator-e2e.json`).

## 2. Token & Auth Security
- Device Bearer tokens are 32-byte CSPRNG tokens stored only as salted SHA-256 hashes (`token_salt`, `token_hash`).
- Token rotation (`POST /api/v1/auth/rotate-token`) preserves a 60-second grace window on `previous_token_hash` (verified in `not-connect-tests.log`).
- Nonce replay protection rejects duplicate `clientNonce` with `409 REPLAY_DETECTED`.
- `EnrollmentRateLimiter` enforces `429 RATE_LIMITED` (`Retry-After`) after 5 invalid invite attempts within 60 seconds.
