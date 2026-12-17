# ECU_DECISION_LOG.md — Architectural Decisions (ECU-01)

| ID | Decision | Rationale | Status |
|---|---|---|---|
| `ECU-ADR-001` | **Git Worktree Isolation (`G:\NOT_WINDOWS_V1.2.0_ECU`, `feature/not-v1.2.0-ecu` from `ab1f5fb`)** | Isolates ECU-1.2.0 from Windows `v1.1.0` Stable (`G:\Source code DoReMi`) and `G:\NOT-Android` without duplicating `.git` history. | `ACTIVE` |
| `ECU-ADR-002` | **Lightweight CSS Custom Properties + WAAPI + `animation-policy.ts` Extension** | Avoids heavy runtime animation libraries; preserves 60 FPS GPU-composited `transform`/`opacity` and ADPO integration. | `PROPOSED` |
| `ECU-ADR-003` | **SQLite `v11` Additive `listening_events` + `recap_archives`** | Fixes `audio-engine.ts:2140` remote blind spot and captures audio/output provenance without breaking `listening_sessions` or `v10` rollback safety before release. | `PROPOSED` |
| `ECU-ADR-004` | **Google Drive OAuth 2.0 PKCE + Loopback (`127.0.0.1`) + `drive.readonly` + GCP `In Production` (Personal Use)** | `drive.file` lacks recursive folder access to pre-existing desktop audio files; `Testing` mode expires refresh tokens in 7 days. Setting GCP to `In Production` for personal use avoids 7-day expiry and avoids CASA audit. | `PROPOSED` |
| `ECU-ADR-005` | **Dedicated `GoogleDriveStreamAdapter` Reusing `RemotePlaybackBuffer` Sizing** | Reuses `RemotePlaybackBuffer` adaptive target & retry pattern without coupling to Connect `X-DoReMi-Source-Revision` or Tailscale `strip-prefix`; handles OAuth `Bearer` refresh mid-stream. | `PROPOSED` |
