# NỐT 2.0 — M05 Reconnect State Machine Report

## 1. Verified Reconnect Guarantees
- **Persistent Host & Device Identity:** Host restarts keep identical `hostId` and `fingerprintSha256`; Android restarts keep `clientInstallationId` and Bearer credential.
- **Emulator Verification (`m05-emulator-e2e.json`):**
  - After pairing, the Windows Rust Host was stopped and restarted on a fresh process with the same isolated `--data-dir`.
  - `NotConnectClient` executed `connectManualReconnect()` without re-entering an invite code: `sameHostId: true`, `sameFingerprint: true`, `deviceCountAfterRestart: 1`, `statusAfterReconnect: "connected"`, `catalogTotalAfterReconnect: 6`.
  - After Host `revoke_device`, subsequent reconnect/catalog calls failed closed (`INVALID_CREDENTIALS` / `403 DEVICE_REVOKED`).

## 2. Physical Pending Items
- **24-Hour Real-Time Elapsed Reconnect, Sleep/Resume, DHCP IP Change & Wi-Fi/4G Switching:** `NOT_RUN / PHYSICAL_PENDING` — cannot be accelerated or claimed from emulator runs; listed in `NOT_2_0_M05_PHYSICAL_UAT_CHECKLIST.md`.
