# NỐT 2.0 — M05-HOTFIX-01 Root Cause Report

**Gate:** `G05` Hotfix (`M05-HOTFIX-01`)  
**Reported Physical Defect:** Honor X9e Pro manual IP connection to `192.168.0.103:48620` failed at `enroll` (`Attempt: 2`, `79 ms`, `ENROLLMENT_FAILED`) with `Hostname 192.168.0.103 not verified` while cert SAN contained `192.168.0.100`, `127.0.0.1`, `10.0.2.2`, `100.86.212.7`, `localhost`, and `not-host.local`.

---

## 1. Forensic Verification on Disk (Read-Only)

Inspection of `C:\Users\Admin\AppData\Local\NOT-2.0-M05\config\host-identity.json` confirmed:
- `hostId`: `39431aee-8b99-47a2-b261-72b3ef048e7a`
- `createdAt`: `2026-12-27T09:22:19.337Z`
- `subject`: `O=NOT Private Music Ecosystem, CN=NOT-Host-39431aee`
- `notBefore`: `1975-01-01`, `notAfter`: `4096-01-01` (unbounded `rcgen` defaults)
- `san`: `DNS Name=localhost, DNS Name=not-host.local, IP Address=127.0.0.1, IP Address=10.0.2.2, IP Address=100.86.212.7, IP Address=192.168.0.100`
- Meanwhile, Windows `Ethernet 2` active DHCP IPv4 on `2026-12-28` was `192.168.0.103`.

## 2. Answers to All 8 Mandatory Investigation Questions (R01)

1. **Why did the certificate still contain the old IP (`192.168.0.100`)?**
   - `load_or_create_identity()` in `native/crates/not-connect/src/identity.rs` only generated the X.509 certificate once when `host-identity.json` did not exist. On all subsequent launches, it returned the cached JSON verbatim without inspecting SANs.
2. **Did the Host re-check IP addresses on startup?**
   - **No.** `ConnectHostServer::start()` called `list_lan_ipv4_addresses()` only for `HostStatusDto.lan_ips`, never comparing them against `cert_pem` SANs.
3. **Did the Host detect DHCP renewal or network interface changes?**
   - **No.** `not-connect` had no OS network-change watcher, no `TlsAcceptor` hot-reload, and `ConnectHostServer` stored `lan_ips` immutably at startup.
4. **When was the certificate regenerated?**
   - **Never** after initial creation of `host-identity.json` (unless the user manually deleted the JSON file).
5. **What was Android pinning — public key, full cert, or another fingerprint?**
   - Android `NotConnectClient.kt` (`createPinnedSslContext` & `createPinnedHostnameVerifier`) pins the **SPKI SHA-256** (`SHA-256(leaf.publicKey.encoded)`), plus calls `leaf.checkValidity()` and verifies hostname/SANs (`defaultHostnameVerifier` OR SAN DNS `"doremi.local"` OR SAN matching `hostname`).
6. **Did Enrollment and Media3 use the same TLS verification mechanism?**
   - **Yes.** Both `NotConnectClient.kt` (`probeHost`, `pinnedJsonRequest`, `readHostJson`) and `NotPlaybackService.kt` (`ConnectAwareDataSource`) used `createPinnedSslContextForHost` + `createPinnedHostnameVerifierForHost`. However, `NotPlaybackService.kt` lacked mid-stream LAN rediscovery on `IOException`, and `NotConnectClient.kt` skipped rediscovery when `selectionMode == "lan-direct"`.
7. **When Host IP changed, were mDNS and pairing payloads updated?**
   - **No.** `MdnsAdvertiser` registered once at startup, `discovery.rs` omitted `addr=`/`id=`/`name=`/`port=`/`mode=` TXT keys expected by Android, and `identity.rs:build_qr_payload` emitted `"type": "not-connect-pair"` instead of `doremi-pair` v1.
8. **Were there multiple conflicting connection-state authorities?**
   - **Partially.** `NotConnectClient.kt` swallowed `SSLException`/`PinMismatch` inside `executeWithFailover` as `HOST_UNREACHABLE`, collapsed `403 DEVICE_REVOKED` and `401` into `INVALID_CREDENTIALS`, and `connect-store.ts` lacked a single-flight debounce guard on `onNetworkChanged` + heartbeat.

## 3. Why M05 Missed This Defect

1. `native/crates/not-connect/tests/m05_host_integration.rs:16` used `.danger_accept_invalid_certs(true)`.
2. `scripts/m05/run-m05-emulator-e2e.mjs` tested exclusively over `adb reverse` on `127.0.0.1` (hardcoded in SAN).
3. `identity.rs` omitted `"doremi.local"` DNS SAN (which legacy `x509-cert.ts` included) and emitted `100.86.212.7` (Tailscale CGNAT) alongside physical LAN IPs.
