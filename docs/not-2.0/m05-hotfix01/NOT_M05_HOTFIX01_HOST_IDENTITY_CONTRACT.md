# NỐT 2.0 — M05-HOTFIX-01 Host Identity Contract

**Principle:** *Persistent Host Identity* and *Dynamic Network Endpoint* are strictly decoupled.

## 1. Persistent Host Identity (Immutable Across IP/NIC Changes)
Stored in `<isolated_profile>/config/host-identity.json` with Windows SDDL owner-only ACL (`D:P(A;;FA;;;OW)(A;;FA;;;SY)`):
- `hostId`: UUID v4 (never changes on IP change, Host restart, or cert renewal).
- `keyPem`: ECDSA P-256 private key (reused on cert renewal; corrupt/mismatched key fails closed with `IdentityError::CorruptKey`).
- `fingerprintSha256` / `shortFingerprint`: SHA-256 of SPKI DER (unchanged across cert renewals).
- `devices[]`: Authorized/revoked devices deduplicated by `clientInstallationId` (1 record per physical phone).

## 2. Dynamic Network Endpoint (Mutable at Runtime)
- `lanIps`: Active RFC 1918 IPv4 addresses (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), physical adapters prioritized over virtual adapters (`vethernet`, `hyper-v`, `wsl`, `vmware`, `vbox`, `docker`, `tailscale`, `wireguard`, `radmin`, `hamachi`).
- Excludes Tailscale CGNAT (`100.64.0.0/10`), loopback (`127.x`), and APIPA (`169.254.x`).
- `certSanIps`, `baseUrls`, `qrPayload` (`doremi-pair` v1), and mDNS records (`_doremi._tcp.local.`) update dynamically via `ConnectHostServer::refresh_network_endpoints()`.
