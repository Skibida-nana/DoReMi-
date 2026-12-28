# NỐT 2.0 — M05-HOTFIX-01 Gate Verdict

**Gate:** `G05-HOTFIX-01 — Dynamic Host Identity, TLS & Reconnection Reliability`  
**Verdict:** **`M05_HOTFIX01_TECHNICAL_PASS_PHYSICAL_PENDING`**

## Verified Pass Criteria
- [x] Root cause of `Hostname 192.168.0.103 not verified` reproduced by failing tests first, then resolved at architecture level (static frozen cert SAN + missing `doremi.local` + missing OS network watcher).
- [x] Full Rust workspace (`not-connect` `5/5`, `tauri-m04` `9/9`), TypeScript `lint` + `fix1-protected-parity` (`4/4`) + `m05-hotfix01-alac-and-connect-parity` (`4/4`), Android `tsc --noEmit` + targeted TS (`13/13`) + Gradle `testDebugUnitTest` all PASS.
- [x] Unmodified M01-R11 APK (`637f740`) backward compatibility AND hardened Hotfix-01 APK (`970CAF4A997A4E85F851F449355F9403D3CC537FA9966199EE2323CAEA4484D9`) full E2E/stress suite (`NET-01/02/03/04/05/06/09/13/14/15/17`, `0` ANR) PASS on `NOT_Phone_QA`.
- [x] M05 R12 residuals closed: `6/6` `ready: true`, `06-server-host-running.png` confirmed as real `ServerPage` Host UI, `0` `ERR_ALAC_DECODE`, verified consistent SHA-256 hashes (`DE6DA3DF721772B1B609C044367617D7979AF65E8574F9F27929C2AC75A7674F`, `BF0CCF00EC187FFFD2EED0AC163805810DD1E287D3D2D178CA836E36022A2D9D`, `970CAF4A997A4E85F851F449355F9403D3CC537FA9966199EE2323CAEA4484D9`), isolation guard `exit 91`, WAN freeze intact, `0` Electron/Node/N-API/FFmpeg.

## Remaining Physical Gate Items (Pending Honor X9e Pro)
- Physical LAN mDNS discovery, QR camera scan, real router DHCP IP change (`NET-07`), Windows sleep/resume (`NET-08`), Wi-Fi<->4G/5G (`NET-10`/`11`), 24h real elapsed reconnect (`NET-12`), 2h continuous physical playback (`NET-16`), and 30× lock/unlock (`NET-18`) per `NOT_M05_HOTFIX01_PHYSICAL_UAT_CHECKLIST.md`.
- **M06 remains paused** until Product Owner signs off Physical UAT.
