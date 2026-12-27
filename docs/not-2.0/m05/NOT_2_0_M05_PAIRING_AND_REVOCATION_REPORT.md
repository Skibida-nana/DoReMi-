# NỐT 2.0 — M05 Pairing & Revocation Report

## 1. Pairing Modes Verified
- **One-Time Invite (`PairingMode::OneTimeInvite`):** Generates an 8-character uppercase code (`XXXX-XXXX`, 15-minute TTL) + QR JSON payload (`type: "not-connect-pair"`). Single-use: consumed immediately on `200 approved`; expired codes return `410 ENROLLMENT_EXPIRED`; invalid codes return `401 INVALID_INVITE`.
- **Manual Approval (`PairingMode::ManualApproval`):** `POST /api/v1/enrollment/requests` returns `202 Accepted` (`status: "pending"`, `requestId`, salted `pollToken`). Client polls `GET /api/v1/enrollment/requests/{id}?pollToken=...` until Host approves (`connect_host_approve_enrollment`) or rejects (`connect_host_reject_enrollment`). Verified in `m05_host_integration.rs`.

## 2. Disconnect vs Forget vs Fail-Closed Revoke
- **Disconnect (`POST /api/v1/auth/disconnect`):** Cleanly ends active session without revoking stored authorization.
- **Revoke (`connect_host_revoke_device`):** Sets `auth_state = "revoked"`, persists `revoked_at`, calls `ActiveStreamRegistry::abort_device_streams(device_id)` to terminate in-flight HTTP chunked streams, and rejects all subsequent requests fail-closed with `403 DEVICE_REVOKED`.
- Verified both in `m05_host_integration.rs` (`403 Forbidden`) and live Emulator E2E (`failClosedRevoke: AndroidBridgeClientError: INVALID_CREDENTIALS`).
