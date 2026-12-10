# RFE_RUNTIME_CAPABILITY_MATRIX.md — Protected Feature Parity & Classification

**Workstream:** `NRC-14 — RFE`
**Status Taxonomy:** `IMPLEMENTED | PARTIAL | MOCKED | UNSUPPORTED | NOT_TESTED | BLOCKED`

| Protected Feature | Electron (`NOT NRC-12 ISDE`) | Tauri v2 PoC (`NOT NRC-14 Tauri`) | Gap / Notes |
| :--- | :--- | :--- | :--- |
| **NỐT Shared React UI & Tokens** | `IMPLEMENTED` | `IMPLEMENTED` | Reuses `src/renderer/src/**` directly via `LosslessDesktopApi` shim |
| **Glass UI (Crystal/Frosted/Ambient/Solid)** | `IMPLEMENTED` | `IMPLEMENTED` (WebView2 158) | Verified CSS `backdrop-filter` & wallpaper overlay in WebView2 |
| **Focus Vinyl + Tonearm + Radial Lyrics** | `IMPLEMENTED` | `IMPLEMENTED` | Same React/SVG/WAAPI components |
| **Native Decoder (FLAC/ALAC/WAV) + WASAPI** | `IMPLEMENTED` (Utility Process) | `IMPLEMENTED` (In-process Rust) | Direct Rust backend; lacks Utility Process OS crash containment |
| **Native DSP (10-band / 8-band EQ / Pure Audio)** | `IMPLEMENTED` | `IMPLEMENTED` | Same `not-audio::dsp` + `not-windows` |
| **SQLite v10 Bounded Library Query (1k–50k)** | `IMPLEMENTED` (`better-sqlite3`) | `IMPLEMENTED` (`rusqlite` fixture) | Read/search/page parity; no `music-metadata` ingestion scanner in Tauri PoC |
| **Artwork / Lyrics / Metadata Overrides** | `IMPLEMENTED` | `PARTIAL` | Read-only fixture support; custom import dialogs omitted in PoC |
| **Mini Player (`NỐT Mini`)** | `IMPLEMENTED` | `PARTIAL` | Main window tested; multi-window transparent Mini Player requires separate `WebviewWindow` lifecycle |
| **Connect (LAN + Tailscale Funnel + TLS SPKI + Remote ALAC)** | `IMPLEMENTED` | `UNSUPPORTED` | High-risk Node `https`/`http`/`tls`/SPKI/Tailscale CLI stack (`~4,500+` LOC) |
| **Codec Engine / FFmpeg / ACRA** | `IMPLEMENTED` | `UNSUPPORTED` | `D13` deferred; FFmpeg subprocess orchestration stays in Node/Electron |
| **IRO & ADPO Resource Authority** | `IMPLEMENTED` | `PARTIAL` | Reuses `not-core` policy; lacks Electron `powerMonitor` AC/battery/suspend parity |
