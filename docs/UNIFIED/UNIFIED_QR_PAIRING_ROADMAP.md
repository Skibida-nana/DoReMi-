# UNIFIED_QR_PAIRING_ROADMAP.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Current State & Roadmap
- Existing LAN/HTTPS Connect QR pairing infrastructure (`qrcode`, `jsqr`, `connect-pairing` contracts) remains intact for Desktop-to-Host pairing.
- **Future Mobile Pairing**: Reusing the same signed short-lived pairing token + `hostId` enrollment model will allow Android Phone / Automotive / TV / Tablet / iOS clients to pair with a Windows Host or receive an encrypted session handoff without duplicating OAuth client JSON setup on mobile.
- No speculative unimplemented mobile UI was added to the Windows build during FIX3.
