# RFE-UAT-FIX5-R2 — Lyrics Capability Matrix

| Source Format | Lyrics Type | Electron Support | Tauri Support Before (FIX5-R1) | Tauri Support After (FIX5-R2) | Test Evidence |
|---|---|---|---|---|---|
| FLAC | Embedded Plain Text (`LYRICS`/`UNSYNCEDLYRICS`) | Supported (`music-metadata`) | Unsupported (`none`) | Supported (`source: "embedded"`, `format: "txt"`, no fake timestamps) | `e2e-fix5-r2-ui.mjs` (`Synthetic FLAC Plain`) |
| FLAC | Embedded Timed LRC (`LYRICS`/`SYNCEDLYRICS`) | Supported (`music-metadata` + `parseLrcContent`) | Unsupported (`none`) | Supported (`source: "embedded"`, `format: "lrc"`, multi-ts + `[offset:]`) | `e2e-fix5-r2-ui.mjs` (`Synthetic FLAC Timed` + Now Playing UI) |
| ALAC / M4A | Embedded Plain/Timed (`©lyr` / `lyrics`) | Supported (`music-metadata`) | Unsupported (`none`) | Supported (`source: "embedded"`, read from original `.m4a`, not WAV cache) | `e2e-fix5-r2-ui.mjs` (`Synthetic ALAC Embedded`) |
| WAV | Embedded ID3 (`USLT`/`SYLT`) | Partial (`music-metadata` ID3v2) | Unsupported (`none`) | Supported when Symphonia exposes `StandardTagKey::Lyrics`/`USLT`/`SYLT`; non-ID3 WAV chunks unsupported | `lyrics_engine.rs` |
| FLAC / ALAC / WAV | Sidecar `.lrc` (UTF-8, BOM, UTF-16 LE/BE) | Supported (`LyricsService` + `decodeLyricsBuffer`) | UTF-8 only, basic `[mm:ss]` only | Full UTF-8/BOM/UTF-16 LE/BE, case-insensitive stem match, multi-ts + `[offset:]` | `lyrics_engine.rs` tests + `e2e-fix5-r2-ui.mjs` (`04-wav-sidecar`) |
| Any | Sidecar `.txt` | Unsupported (only `.lrc` auto-discovered) | Unsupported | Unsupported (matches Electron policy) | `lyrics-service.ts` |
