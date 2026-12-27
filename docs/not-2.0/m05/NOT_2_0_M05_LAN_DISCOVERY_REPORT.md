# NỐT 2.0 — M05 LAN Discovery Report

## 1. Implementation (`native/crates/not-connect/src/discovery.rs`)
- **mDNS Service Advertising:** Uses `mdns-sd 0.13` to advertise `_doremi._tcp.local.` with `hostId`, truncated SPKI fingerprint (`fp`), and protocol version (`v=1`) across private non-loopback, non-link-local IPv4 interfaces returned by `local-ip-address`.
- **Interface Enumeration:** `list_lan_ipv4_addresses()` filters out loopback (`127.0.0.0/8`), link-local (`169.254.0.0/16`), and non-RFC1918 public IPs, falling back to `127.0.0.1` only when no private LAN interface is active.
- **Manual Fallback:** QR pairing payload (`baseUrl`, `host`, `port`, `spkiSha256`, `inviteCode`) and manual IP+port entry remain available when mDNS is blocked or in emulator environments (`10.0.2.2` / `adb reverse`).

## 2. Verification Status
- **Automated / Emulator:** mDNS advertiser lifecycle + private IPv4 enumeration compiled and verified; ADB-reverse LAN Direct pairing & probe verified on `NOT_Phone_QA` (`m05-emulator-e2e.json`).
- **Physical 2-Device LAN mDNS (Honor X9e Pro + Windows Wi-Fi/Ethernet):** `NOT_RUN / PHYSICAL_PENDING` — requires physical Honor X9e Pro on the same physical LAN.
