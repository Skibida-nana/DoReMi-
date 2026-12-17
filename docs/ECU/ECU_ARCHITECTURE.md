# ECU_ARCHITECTURE.md — NỐT v1.2.0 Integrated Architecture

## 1. Verified Baseline Architecture (v1.1.0)
- **Runtime:** Electron `45.4.1` (Main + Preload + Sandboxed Renderer) + React `19.0.1` + TypeScript + Vite `8.3.0` + Tailwind CSS `4.3.3`.
- **Persistence:** SQLite (`better-sqlite3` `13.2.0`, WAL mode, schema `v10`) in `%APPDATA%\Lossless Player\library.db` (packaged) or `%APPDATA%\lossless-player` (dev).
- **Audio Engine:** Dual-path Single Playback Ownership in `AudioEngine` (`src/renderer/src/player/audio-engine.ts`):
  - **WebAudio/HTMLAudio Path:** `lossless-media://` custom scheme → `audio-stream-handler.ts` (Local) or `ConnectClientService` (LAN/Remote HTTPS) + `AudioDspGraph` + `@mgz-dev/alac` WASM.
  - **Native Rust Path (opt-in `--nrc04-native-audio` / `--nrc15a`):** `NativeAudioService` → Electron `UtilityProcess` → NAPI-RS `not-windows` (`wasapi`) + `not-audio` (`symphonia`, DSP, PCM ring) + `not-core` (`ResourcePolicyEngine`).
- **Resource & Power:** `IroResourceCoordinator` + `AdpoPolicyEngine` (6 orthogonal state dimensions) + `resolveUiAnimationPolicy` (`data-app-hidden`, `data-resume-sync`).

## 2. ECU Pillar Integration Architecture
1. **Pillar A — NỐT Motion System (Renderer + Shared):**
   - Extends `src/renderer/src/utils/animation-policy.ts` with 5 adaptive modes (`auto`, `full`, `balanced`, `lite`, `reduced`) fed by ADPO `pressure` + OS `prefers-reduced-motion` + `document.hidden`.
   - Adds centralized CSS custom properties (`--not-dur-*`, `--not-ease-*`) in `src/renderer/src/styles/motion-tokens.css` and shared React/WAAPI primitives without adding heavy third-party animation frameworks.
2. **Pillar B — Listening History & NỐT Recap (Shared + Main SQLite + Renderer):**
   - Extends SQLite from `v10` → `v11` (additive tables `listening_events` and `recap_archives`, preserving `listening_sessions` & `listening_daily_buckets`).
   - Instruments `AudioEngine` for **all** sources (`local`, `lan`, `remote-https`, `gdrive`), separating source metadata from verified output (`output_mode`, `output_sample_rate_hz`, `output_bit_depth`, `bit_perfect_verified`).
   - Pure shared TypeScript aggregation (`src/shared/utils/recap-engine.ts`) computes Recap metrics, Audiophile Recap, and deterministic Listening Personality locally.
3. **Pillar C — Google Drive Cloud Music (Main + Preload + Shared + Renderer):**
   - `GoogleDriveAuthService` (PKCE `S256` + Loopback `127.0.0.1` + Electron `safeStorage` DPAPI token vault).
   - `GoogleDriveSyncService` (`files.list` + `changes.list` incremental sync → SQLite `v12` additive `cloud_accounts`, `cloud_folders`, `cloud_tracks`, `cloud_cache_entries` tables).
   - `GoogleDriveStreamAdapter` + `CloudAudioCache` (`lossless-media://gdrive-track/<accountId>/<fileId>` with HTTP `206` Range, adaptive read-ahead, LRU disk cache, and explicit offline downloads).
   - Integrates into `LibrarySourceId` (`gdrive:<accountId>`) and `uiStore` Unified Library (`Tất cả nguồn`), extending `trackLibrarySource()` in `src/shared/contracts/library-source.ts:17` (which currently treats all non-Connect IDs as `'local'`).
