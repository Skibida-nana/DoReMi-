# NỐT 2.0 — M01-R11 Real Host–Client Integration Report

**Workstream:** `R11-C`  
**Windows Host:** Packaged `qa/packaged/not-2.0-m01-reference/windows/win-unpacked/NOT.exe` (`--host-v2-uat`, isolated `NOT-Host-v2-UAT\library.db`, `58` tracks including `02_r11_synthetic_flac.flac` & `03_r11_synthetic_alac.m4a`)  
**Android Client:** `qa/packaged/not-2.0-m01-reference/android/not-android-m01-reference-debug.apk` (`637f740`) on `NOT_Phone_QA`  
**Raw Log:** `docs/not-2.0/qa/r11/host-client-integration-log.json`

## 1. Real Integration Results (Zero Mock Server)
| Step | Scenario | Observed Result | Status |
|---|---|---|---|
| 1 | Start packaged Windows Host (`--host-v2-uat`) | `hostState: "STANDBY"`, `port: 48620`, `hostId: "1db904d5-..."` | `PASS` |
| 2 | Pair Android Emulator via `10.0.2.2:48620` + invite code | `status: "connected"`, `transport: "lan-direct"` | `PASS` |
| 3 | Authorize device uniqueness on Host | `devices: 1` (single persistent `clientInstallationId`) | `PASS` |
| 4 | Restart BOTH Android app & Windows Host -> silent reconnect | `status: "connected"`, `hostId: "1db904d5-..."`, `devices: 1` (no re-pair, no duplicate) | `PASS` |
| 5 | Stop Windows Host -> verify offline state | `status: "error"` (no fake `connected` badge) | `PASS` |
| 6 | Restart Windows Host -> auto-recovery | `status: "connected"` | `PASS` |
| 7 | Explicit Disconnect | `status: "disconnected"` | `PASS` |
| 8 | Re-pair & Revoke Client on Windows Host | Revoked device `8d24ab39-...`; Android snapshot transitions to `status: "error"` (blocked) | `PASS` |

## 2. Emulator Network Topology & Physical Scope Limits
- Emulator NAT (`10.0.2.2`) does not forward physical LAN mDNS broadcasts; pairing was executed via `10.0.2.2:48620` TLS + SPKI pinning.
- Physical Wi-Fi mDNS discovery, real router DHCP IP swap, QR camera scan, and true 24-hour reconnect remain `NOT_RUN` pending Owner Honor X9e Pro UAT.
