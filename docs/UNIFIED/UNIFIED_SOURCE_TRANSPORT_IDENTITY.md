# UNIFIED_SOURCE_TRANSPORT_IDENTITY.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Logical Identity vs. Network Transport
- A Connect Host always retains a single logical source ID (`connect:<hostId>`) regardless of whether the active connection is `lan-direct`, `remote-https`, or a tunnel endpoint (`*.trycloudflare.com`, `*.ts.net`, etc.).
- Switching between LAN, Remote HTTPS, and Tunnel updates `activeTransport` metadata (`inferConnectTransport`) without creating a second library source or duplicating `remote:<hostId>:<trackId>` entries.
- Google Drive tracks use `gdrive:<accountId>:<fileId>` and `sourceId: 'gdrive'`, isolated from both `local` and `connect:<hostId>`.
