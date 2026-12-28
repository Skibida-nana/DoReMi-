# CURRENT STATE — NỐT 2.0

- **Active Branch (Windows):** `fix/not-2.0-m05-hotfix01-connect-reliability` (base `7510ad4`)
- **Active Branch (Android):** `fix/not-2.0-m05-hotfix01-android-connect` (base `637f740`)
- **Current Gate:** **`G05-HOTFIX-01 — M05_HOTFIX01_TECHNICAL_PASS_PHYSICAL_PENDING`**
- **Windows Hotfix-01 Executable:** `qa/packaged/not-2.0-m05-hotfix01-connect-reliability/windows/not-2-m05-hotfix01.exe` (`SHA-256: DE6DA3DF721772B1B609C044367617D7979AF65E8574F9F27929C2AC75A7674F`)
- **Windows Hotfix-01 Installer:** `qa/packaged/not-2.0-m05-hotfix01-connect-reliability/windows/NOT-2.0-M05-Hotfix01-x64-setup.exe` (`SHA-256: BF0CCF00EC187FFFD2EED0AC163805810DD1E287D3D2D178CA836E36022A2D9D`)
- **Android Hotfix-01 APK:** `qa/packaged/not-2.0-m05-hotfix01-connect-reliability/android/not-android-m05-hotfix01-debug.apk` (`SHA-256: 970CAF4A997A4E85F851F449355F9403D3CC537FA9966199EE2323CAEA4484D9`)
- **M05 Reference Artifacts (Preserved):** `qa/packaged/not-2.0-m05-ecosystem-reference/` (`B611B343...`, `EAFC1D0B...`, `B6AF6DA7...`)
- **Protected Baselines:** M00 backup, Stable `v1.2.0` (`A5815CC8...`), M03, M05, M01-R11 APK intact. Isolation guard `exit 91` PASS, WAN freeze active.
- **Physical Pending:** Honor X9e Pro physical LAN mDNS, QR camera, real DHCP (`NET-07`), sleep/resume (`NET-08`), Wi-Fi<->4G/5G (`NET-10`/`11`), 24h reconnect (`NET-12`), 2h soak (`NET-16`), 30× lock/unlock (`NET-18`) per `docs/not-2.0/m05-hotfix01/NOT_M05_HOTFIX01_PHYSICAL_UAT_CHECKLIST.md`.
