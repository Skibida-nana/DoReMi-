# NRC_03_04_COORDINATION.md — Joint Antigravity × Codex Coordination Contract

- **Last Updated:** 2026-12-04
- **Workstream:** `NRC-03` (Native Audio Engine & Lossless Decoder) + `NRC-04` (Windows Native Audio Output & Bit-perfect Playback)
- **Branch:** `feature/nrc-windows-native-core` (from `ef3d4b3`)
- **Current Stage:** `STAGE_0_COMPLETE · STAGE_1_IN_PROGRESS` (Antigravity read-only audit & regression prep complete; awaiting Codex Stage 1–3 & `docs/native-core/NRC_03_04_NATIVE_AUDIO_CONTRACT.md`)
- **Active Agent:** `Antigravity` (idle/waiting on Codex backend contract) / `Codex` (pending Stage 1–3 backend)
- **Canonical Backend Contract:** `docs/native-core/NRC_03_04_NATIVE_AUDIO_CONTRACT.md` *(owned by Codex; must be published before Antigravity Stage 4)*

---

## 1. File Ownership Matrix

| Owner | Scope & Files |
|---|---|
| **AGENT A — CODEX** | `native/**` (`Cargo.toml`, `Cargo.lock`, `crates/not-core`, `crates/not-audio`, `crates/not-windows`), `src/main/native/**` (`protocol.ts`, `service.ts`, `worker.ts`, `experimental-entry.ts`, `verify.ts`), `src/main/ipc/register-ipc.ts` (native audio IPC handlers), `src/shared/contracts/channels.ts` (native audio channels), `src/shared/types/native-audio.ts` (or equivalent contract types), `electron.vite.nrc02.config.ts` / `scripts/nrc02/*` / `scripts/nrc03*` / `scripts/nrc04*`, `qa/packaged/nrc04/`, Rust & backend tests, `docs/native-core/NRC_03_04_NATIVE_AUDIO_CONTRACT.md`, `docs/native-core/NRC_03_*`, backend `NRC_04_*`. |
| **AGENT B — ANTIGRAVITY** | `src/preload/index.ts` & `src/shared/types/ipc.ts` (renderer exposure of Codex-published contract, coordinated with Codex), `src/renderer/src/player/audio-engine.ts` (Single Playback Ownership adapter + clock sync), `src/renderer/src/stores/player-store.ts`, `src/renderer/src/stores/ui-store.ts`, `src/renderer/src/pages/SettingsPage.tsx` (experimental Audio Output settings), `src/renderer/src/pages/AudioLabPage.tsx` (compact Signal Path), UI/playback compatibility verification (`VinylTurntable.tsx`, `FocusMinimalLyrics.tsx`, `MiniPlayer.tsx`, `DesktopMiniPlayerApp.tsx`), UI/UX regression & physical UAT guide (`NRC_04_UI_INTEGRATION_REPORT.md`, `NRC_04_PHYSICAL_UAT_GUIDE.md`), joint `NRC_03_04_OWNER_REVIEW.md` & `.ai-context/*` sync at Stage 8. |
| **PROTECTED (DO NOT REGRESS)** | `release/v1.0.0/*` (SHA-256 verified), `src/main/database/migrations.ts` (SQLite v10), `src/main/services/connect/*`, `src/renderer/src/components/FocusMinimalLyrics.tsx`, `src/renderer/src/utils/focus-radial-layout.ts`, `src/renderer/src/utils/vinyl-geometry.ts`, `src/renderer/src/components/EditorialPlaylistGallery.tsx`, Android (`N/A` in repo, remains PAUSED). |

---

## 2. Stage 0 Baseline Verification (Verified 2026-12-04 by Antigravity)

- **Branch / HEAD:** `feature/nrc-windows-native-core` at `ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`
- **Rust Toolchain:** `rustc 1.100.1 (20ddd0171 2026-11-25)`, `cargo 1.100.1 (3acc79c0c 2026-11-05)` in `%USERPROFILE%\.cargo\bin`, `native/` workspace has `not-core` + `not-windows` (NAPI-RS 3.16.3), `rust-toolchain.toml` pinned to `1.100.1`.
- **Electron / Runtime:** Electron `45.4.1`, React `19.3.1`, TypeScript `7.0.2`, `better-sqlite3` `13.2.0`, SQLite `v10`.
- **Windows Stable v1.0.0 Artifacts (`release/v1.0.0/`):**
  - `NOT-1.0.0-x64-setup.exe`: `3B42FDDAB987B4344758C9EAB9E09B5E47EAD9B41F00EDF2462A0A6234C59AF1`
  - `NOT-1.0.0-x64-portable.exe`: `E6CC411E451FA024DC1F5116C71C0967B42B8CDF15E08E461A89365613D70092`
  - `NOT-1.0.0-x64-portable.zip`: `E29BD55EFC4C446391AF2E00C84C34933CC25872E50FF849277F55BCF901EC7E`
- **Android:** No Android source in workspace; PAUSED.

---

## 3. Antigravity Stage 1 Read-Only Renderer Audit & Stage 4 Plan

1. **Single Authoritative Playback State (`PlaybackState` in `src/shared/types/player.ts`):**
   - All UI consumers (`MiniPlayer.tsx`, `DesktopMiniPlayerApp.tsx`, `NowPlayingPage.tsx`, `VinylTurntable.tsx`, `FocusMinimalLyrics.tsx`, `PlaybackBar.tsx`, `PlaybackQueuePanel.tsx`, `SessionRestoreCoordinator`) subscribe to `player-store.ts` (`usePlaybackState`, `usePlaybackCoreState`, `usePlaybackStatus`, `usePlaybackTrackId`, `usePlaybackTimeSeconds`, `useActiveLyricGroupIndex`, `usePlaybackQueueState`, `useAudioDspState`).
   - Routing native playback commands & authoritative events through `AudioEngine` (`src/renderer/src/player/audio-engine.ts`) preserves queue ownership, `playbackGeneration`, `Play Next` LIFO, `Previous` 3s rule, `Auto Continue`, `Repeat`, `Shuffle`, `Sleep Timer`, `Session Restore` (paused), `Statistics`, `Focus Vinyl`, `Radial Lyrics`, and `Mini Player` with zero duplicate clocks.
2. **Audio Output Settings (`src/renderer/src/pages/SettingsPage.tsx` `section === 'audio'`):**
   - Experimental-only controls (hidden/disabled when native runtime is unavailable or disabled by default):
     - Playback Engine (`Existing Engine` | `Native Audio — Experimental`)
     - Output Device (`System Default` + enumerated WASAPI endpoints)
     - Native Output Mode (`Shared` | `Exclusive`)
     - Pure Audio toggle (only exposed if backend contract supports it; warns/rejects incompatible EQ/ReplayGain/Fade combinations per NRC-04 Stage E).
3. **Audio Lab Signal Path (`src/renderer/src/pages/AudioLabPage.tsx`):**
   - Compact `Source → Decoder → PCM → DSP → Output Mode → Audio Device` strip driven strictly by the backend/application contract, using honest verification labels (`HARDWARE_OUTPUT_NOT_VERIFIED` / `Exclusive — Format Matched` / `Output Fallback` / `Unsupported Format`) and never displaying a static green Bit-perfect badge.

---

## 4. Handoff & Status Log

| Stage | Owner | Status | Notes |
|---|---|---|---|
| Stage 0 | Both | `COMPLETE` | Baseline & SHA-256 verified, coordination contract created. |
| Stage 1 | Codex / Antigravity | `COMPLETE` | Read-only renderer audit & `docs/native-core/NRC_03_04_NATIVE_AUDIO_CONTRACT.md` published. |
| Stage 2 | Codex | `VERIFIED` | `not-audio` Symphonia FLAC/ALAC/WAV PCM parity & seek/corrupt tests (`12/12` Rust). |
| Stage 3 | Codex | `COMPLETE` | WASAPI Shared/Exclusive, `IMMNotificationClient`, `IAudioClock`, Main IPC & `audio-worker`. |
| Stage 4 | Antigravity | `COMPLETE` | Preload, `NativeAudioAdapter`, `AudioEngine` single-ownership, `SettingsPage`, `AudioLabPage`. |
| Stage 5–8 | Both (Antigravity finalized) | `OWNER_REVIEW` | Fixed `audio-service.ts` generation bug, rebuilt `qa/packaged/nrc04/` (`11/11 PASS`), `323/323` Node & Electron non-FFmpeg PASS, consolidated `NRC_03_04_OWNER_REVIEW.md`. |
