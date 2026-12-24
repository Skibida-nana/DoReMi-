# NỐT Cross-Platform Compatibility Matrix

| Capability | Combo A: Stable `v1.2.0` + `RC13` | Combo B: Host `v2.0` + `RC13` | Combo C: Host `v2.0` + `RC12-HF1` |
|---|---|---|---|
| Capability Negotiation (`/capabilities`) | **PASS** (`apiVersion: 1`) | **PASS** (`apiVersion: 2`, `features`) | **PASS** (backward-compatible) |
| LAN Discovery & SPKI Pinning | **PASS** | **PASS** | **PASS** |
| Persistent `clientInstallationId` Deduplication | Ignored safely by `v1.2.0` | **PASS** (`1` row across re-enroll) | N/A (`v1` client) -> preserved on upgrade to `RC13` |
| Remote Library Sync, Lyrics, FLAC/ALAC Stream | **PASS** | **PASS** (`6/6`, FLAC+ALAC+Seek+Next+Prev) | **PASS** (`6/6`) |
| Host Shuffle (`POST /api/v1/playback/shuffle`) | `404` -> `UNSUPPORTED_CAPABILITY` fallback | **PASS** (`remote::<hostId>::<uuid>`) | N/A (client fallback) |
| Host Recommendation (`POST /api/v1/playback/recommendations`) | `404` -> `UNSUPPORTED_CAPABILITY` fallback | **PASS** (API) / Autoplay UI `PENDING_PHYSICAL_UAT` | N/A (client fallback) |
| Remote HTTPS Tailscale Funnel (`4G/5G`) | `PENDING_PHYSICAL_UAT` | Host Gateway **PASS**; RC13 `connect-store.ts:59` mount-path caveat | `PENDING_PHYSICAL_UAT` |
