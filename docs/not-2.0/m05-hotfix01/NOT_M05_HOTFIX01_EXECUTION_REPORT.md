# NỐT 2.0 — M05-HOTFIX-01 Execution Report

**Verdict:** **`M05_HOTFIX01_TECHNICAL_PASS_PHYSICAL_PENDING`**  
**Windows Branch:** `fix/not-2.0-m05-hotfix01-connect-reliability` (base `7510ad4ca9391a9fa8b7c0c203ca29c1415b58e3`)  
**Android Branch:** `fix/not-2.0-m05-hotfix01-android-connect` (base `637f740299bfe7c158b9f8958e4cd8f22403fc29`)

## Staged Final Artifacts (Verified SHA-256)
- **Windows Standalone EXE:** `qa/packaged/not-2.0-m05-hotfix01-connect-reliability/windows/not-2-m05-hotfix01.exe` (`23,120,384 B`, `SHA-256: DE6DA3DF721772B1B609C044367617D7979AF65E8574F9F27929C2AC75A7674F`)
- **Windows NSIS Installer:** `qa/packaged/not-2.0-m05-hotfix01-connect-reliability/windows/NOT-2.0-M05-Hotfix01-x64-setup.exe` (`8,295,292 B`, `SHA-256: BF0CCF00EC187FFFD2EED0AC163805810DD1E287D3D2D178CA836E36022A2D9D`)
- **Android Hardened APK:** `qa/packaged/not-2.0-m05-hotfix01-connect-reliability/android/not-android-m05-hotfix01-debug.apk` (`10,658,401 B`, `SHA-256: 970CAF4A997A4E85F851F449355F9403D3CC537FA9966199EE2323CAEA4484D9`)

## Summary of Implemented Changes
1. **Dynamic Host Identity & TLS Lifecycle (`not-connect`):** Decoupled Persistent Host Identity (`hostId`, ECDSA P-256 keypair, SPKI SHA-256, `devices`) from Dynamic Network Endpoints; added pure-Rust DER X.509 inspector (`inspect_certificate_pem`), key-preserving cert renewal (`365d`, `doremi.local` + `not-host.local` + active RFC1918 LAN IPs), atomic `Arc<RwLock<TlsAcceptor>>` hot-reload, Windows SDDL owner-only ACLs, `doremi-pair` v1 QR payload, and Android-compatible mDNS TXT records.
2. **Event-Driven Network Watcher (`network_watcher.rs`):** Win32 `NotifyUnicastIpAddressChange` + `NotifyIpInterfaceChange` + 30s sleep/resume jump detector with `800 ms` debounce and `CancelMibChangeNotify2` cleanup.
3. **Tauri Host & R12 Residuals (`tauri-m04`):** Wired `connect:host-status-changed` events, `QRCode.toDataURL` offline QR generation, deterministic `get_startup_url_query` (fixing `?route=server` race and `ready: false` capture logs), and verified `0` `ERR_ALAC_DECODE`.
4. **Android Reconnection Hardening (`g:\NOT-Android-Phone`):** Enabled `lan-direct` rediscovery, preserved `PIN_MISMATCH`/`TLS_ERROR`/`DEVICE_REVOKED`/`AUTHENTICATION_EXPIRED` distinctions, added mid-stream IP-change recovery in `NotPlaybackService.kt`, and added single-flight debounce in `connect-store.ts`.
