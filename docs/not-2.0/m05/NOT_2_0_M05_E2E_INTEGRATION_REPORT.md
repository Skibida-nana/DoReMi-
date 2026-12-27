# NỐT 2.0 — M05 E2E Integration Report

**Evidence File:** `docs/not-2.0/m05/evidence/m05-emulator-e2e.json`  
**AVD:** `NOT_Phone_QA` | **APK:** Unmodified M01-R11 (`637f740`) | **Host:** Packaged `not-2-m05-ecosystem.exe` (`--headless-host --host-port=48621`)

| Step | Result | Observed Evidence |
|---|---|---|
| 1. Host Start | **PASS** | `hostId: 3b08be92-ef42-4d97-b8ba-46fa5a7f5237`, `shortFingerprint: C32884F41D64`, `remoteAccessFrozen: true` |
| 2. Capabilities + SPKI Probe | **PASS** | ECDSA P-256 SPKI SHA-256 verified |
| 3. Invalid Invite Rejection | **PASS** | Rejected with `INVALID_INVITE` |
| 4. TLS/SPKI Pairing | **PASS** | `status: "connected"`, `transport: "lan-direct"` |
| 5. Remote Catalog Load | **PASS** | `total: 6` (ALAC, FLAC, WAV) |
| 6. Media3 FLAC Streaming | **PASS** | `isPlaying: true`, `positionMs: 1749` |
| 7. HTTP `206` Range Seek | **PASS** | `seekTargetMs: 1200`, `observedPositionMs: 1788` |
| 8. Media3 ALAC Streaming | **PASS** | `isPlaying: true`, `positionMs: 1477` |
| 9. Host Shuffle | **PASS** | Independent `hostShuffle` call succeeded |
| 10. Host Restart Silent Reconnect | **PASS** | `sameHostId: true`, `sameFingerprint: true`, `deviceCountAfterRestart: 1`, `statusAfterReconnect: "connected"` |
| 11. Fail-Closed Revoke | **PASS** | `AndroidBridgeClientError: INVALID_CREDENTIALS` |
| 12. Physical Honor X9e Pro / 24h Reconnect / 2-Device mDNS | **NOT_RUN / PHYSICAL_PENDING** | No physical Android device connected on ADB |
