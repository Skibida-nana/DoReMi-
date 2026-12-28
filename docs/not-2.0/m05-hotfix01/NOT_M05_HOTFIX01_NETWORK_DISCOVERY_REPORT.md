# NỐT 2.0 — M05-HOTFIX-01 Network Change Detection & Discovery Report

## 1. Event-Driven Windows Network Watcher (`network_watcher.rs`)
- Uses Win32 IP Helper APIs `NotifyUnicastIpAddressChange(AF_INET)` and `NotifyIpInterfaceChange(AF_INET)` with `CancelMibChangeNotify2` cleanup in `Drop`.
- Includes a 30s monotonic-vs-wall-clock sleep/resume jump detector (`>15s` drift emits `SleepResume`).
- Debounces bursty OS notifications by `800 ms` before invoking `refresh_network_endpoints_inner()`, keeping idle CPU near `0%` (`0.078s` total CPU across idle/startup).

## 2. mDNS & QR Discovery Alignment (`discovery.rs`, `tauri-connect-bridge.ts`)
- `MdnsAdvertiser` emits Android-compatible TXT keys (`v=2`, `id`, `hostId`, `name`, `port`, `mode=lan-direct`, `fp`, `addr`) and supports live `update_endpoints(&lan_ips)` re-registration.
- `build_qr_payload()` emits `doremi-pair` v1 (`protocol: "doremi-pair"`, `version: 1`, `endpoints: [{ transport: "lan-https", address, port }]`, `identityAlgorithm: "spki-sha256"`, colon-uppercase `identityFingerprint`, `invitation`, `expiresAt`).
- `tauri-connect-bridge.ts` generates offline `qrDataUrl` via `qrcode` and subscribes to `connect:host-status-changed` events.
