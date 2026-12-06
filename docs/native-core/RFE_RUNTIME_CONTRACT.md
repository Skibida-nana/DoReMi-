# RFE_RUNTIME_CONTRACT.md — Runtime-Neutral Application Contract (v1)

**Workstream:** `NRC-14 — RFE (Electron vs Tauri)`
**Invariant:** Preserve `LosslessDesktopApi` semantics (`src/shared/types/ipc.ts`); do not rewrite Electron Main or create a second global store.

## 1. Runtime Domains

| Domain | Electron Implementation | Tauri v2 PoC Implementation | Capability Status |
| :--- | :--- | :--- | :--- |
| `audio` | `NativeAudioService` (`nrc04-worker` Utility Process + `not-windows.dll`) + WebAudio Existing Engine | Direct Rust backend linking `not-audio` + `not-windows` (`WasapiOutput`) + WebView2 WebAudio | **PoC Implemented** (WASAPI + DSP + Pure Audio) |
| `library` | `LibraryService` + `better-sqlite3` (`SQLite v10`) + `music-metadata` | Rust `rusqlite` read-only/fixture `SQLite v10` bounded query (`LIBRARY_GET_SUMMARY`, `LIBRARY_QUERY_PAGE`, `LIBRARY_QUERY_IDS`) | **PoC Implemented** (query/search; no `music-metadata` scanner) |
| `settings` | `ProfileService` + `userData` JSON/SQLite | Isolated Tauri app data dir (`com.losslessplayer.nrc14.tauri`) JSON preferences (Glass modes, Accent, Custom BG) | **PoC Implemented** |
| `window` | `BrowserWindow` + `MiniPlayerWindowManager` + `powerMonitor` | Tauri `WebviewWindow` (Main + optional transparent Mini Player check) | **PoC Partial** |
| `resources` | `IroResourceCoordinator` + `AdpoPolicyEngine` | Shared `not-core::ResourcePolicyEngine` + `sysinfo` / Windows memory adapter | **PoC Implemented** |
| `connect` | `ConnectHostService` + `ConnectClientService` + TLS SPKI + Tailscale Funnel + `RemoteAlacStreamManager` | **UNSUPPORTED IN POC** (Feasibility & migration cost evaluated only; no trust-boundary bypass) | **UNSUPPORTED (Gap Recorded)** |

## 2. Security & Isolation Invariants

1. **No Blanket Capabilities:** Tauri `capabilities/default.json` grants only explicit window & app-defined commands (`native_audio_*`, `library_*`, `settings_*`, `app_info`). Zero unrestricted `fs:*`, zero `shell:*`, zero arbitrary `http:*`.
2. **Audio Fidelity:** Both runtimes reuse the exact same `not-audio` Symphonia decoder, `not-audio::dsp` RBJ EQ / ReplayGain / AutoHeadroom, and `not-windows` WASAPI output.
3. **Separate Identity:** Tauri PoC uses `com.losslessplayer.nrc14.tauri` and an isolated temp/fixture DB — never touches `%APPDATA%\Lossless Player\library.db`.
