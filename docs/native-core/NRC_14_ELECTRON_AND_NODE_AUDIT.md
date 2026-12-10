# NRC_14_ELECTRON_AND_NODE_AUDIT.md — Electron & Node.js Dependency Inventory

**Workstream:** `NRC-14 — RFE`

## 1. Electron Runtime Dependency Inventory

| API / Surface | Call Sites | Classification | Tauri v2 Equivalent / Adapter Cost |
| :--- | :--- | :--- | :--- |
| `BrowserWindow` + `MiniPlayerWindowManager` | `src/main/windows/main-window.ts`, `mini-player-window.ts` | Electron-specific | `tauri::WebviewWindowBuilder`; transparent `NỐT Mini` multi-window requires careful WebView2 `transparent` + DPI clamping |
| `UtilityProcess` (`nrc04-worker`, `nrc02-worker`) | `src/main/native/audio-service.ts`, `service.ts` | Electron-specific | Direct Rust backend (loses OS process crash containment) OR separate spawned Rust worker process (`Option B`) |
| `contextBridge` / `ipcMain` / `ipcRenderer` | `src/preload/index.ts`, `src/main/ipc/register-ipc.ts` (~110 channels) | Requires adapter | Tauri `#[tauri::command]` + `window.__TAURI_INTERNALS__.invoke` shim |
| `protocol.handle('lossless-media')` | `src/main/services/audio-protocol.ts` | Electron-specific | `tauri::Builder::register_asynchronous_uri_scheme_protocol` (`206 Partial Content` Range streaming) |
| `powerMonitor` + `powerSaveBlocker` | `src/main/index.ts`, `host-power-manager.ts` | Electron-specific | Windows Win32 `WM_POWERBROADCAST` + `SetThreadExecutionState` adapter in Rust |
| `Tray`, `Menu`, `dialog`, `shell`, `nativeTheme` | `system-appearance-service.ts`, `register-ipc.ts` | Requires adapter | `tauri::tray`, `tauri-plugin-dialog`, `winreg`/WinRT theme listener |

---

## 2. Node.js Main Process Service Inventory & Migration Complexity

| Service | LOC / Scope | Native / Node Dependencies | Migration Complexity | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **React Renderer (`src/renderer/src/**`)** | ~60+ components/stores | Browser DOM, WebAudio, `window.losslessApi` | **LOW** | Direct reuse via `LosslessDesktopApi` shim |
| **Native Audio Core (`not-core`, `not-audio`, `not-windows`)** | Rust workspace | `symphonia`, Win32 WASAPI | **LOW** | Direct Rust linking (drops NAPI-RS layer) |
| **Library & SQLite v10 (`LibraryService`, `repositories`)** | `better-sqlite3`, `chokidar`/fs | Native `.node` addon, `fs.realpath` | **MEDIUM** | `rusqlite` reads/queries `SQLite v10` cleanly; `music-metadata` ingestion (`ADR-061`) has **HIGH** replacement cost |
| **Metadata (`music-metadata`) & Artwork (`sharp`/nativeImage)** | `metadata-service.ts`, `artwork-service.ts` | Node Streams, `music-metadata`, `nativeImage` | **HIGH** | `ADR-061` found Symphonia lacks ALAC bit depth/ReplayGain & WAV ID3 tags; requires `lofty` audit or Node sidecar |
| **Codec Engine (`CodecManager`, `AudioProcessingService`)** | ~6,800 LOC | `child_process.spawn`, PE header parser, SHA-256 | **HIGH** | Deferred under `D13`; would need full Rust port or sidecar |
| **Connect (`Host`, `Client`, `RemoteAlac`, `TailscaleFunnel`)** | ~4,500+ LOC | `node:https`, `tls` SPKI, `node:http`, `tailscale` CLI, `@mgz-dev/alac` | **CRITICAL** | Highest-risk subsystem; rewriting TLS SPKI pinning + Tailscale Funnel + HTTP Range cache + Remote ALAC in Rust is multi-week work |
