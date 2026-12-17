# ECU_PROTECTED_BASELINE.md — Protected Baselines & Isolation

## 1. Protected Baselines (Immutable during ECU)
| Baseline | Location | Git Branch / Commit | Key Artifacts / SHA-256 |
|---|---|---|---|
| **Windows v1.1.0 Stable Source** | `G:\Source code DoReMi` | `feature/nrc-windows-native-core` @ `ab1f5fb` (clean) | `src/`, `native/`, `package.json` |
| **Windows v1.1.0 Stable Artifacts** | `G:\Source code DoReMi\release\v1.1.0-not-uxr-fix1-stable-candidate\` | Built from `v1.1.0` candidate | `NOT-1.1.0-x64-setup.exe` (`8ee83103...`), `NOT-1.1.0-x64-portable.exe` (`6dc0f941...`), `NOT-1.1.0-x64-portable.zip` (`c3f81333...`), `win-unpacked/NOT.exe` (`ac81aac9...`) |
| **Windows v1.0.0 Stable Artifacts** | `G:\Source code DoReMi\release\v1.0.0\` | Historical release | Preserved untouched |
| **Native Rust Addon (`addon.node`)** | `native/target/nrc04/addon.node` | `ab1f5fb` | `19457C867FCD2C2DE1D0763F6C81AFA93CF6EF61D11247454E9A336A548BC83D` |
| **Android Workspace** | `G:\NOT-Android` | `main` @ `8724db8` (active local changes) | `android/`, `src/`, `native/` — READ-ONLY |

## 2. ECU Isolated Development Workspace
- **Git Worktree:** `G:\NOT_WINDOWS_V1.2.0_ECU`
- **Branch:** `feature/not-v1.2.0-ecu` (branched from `ab1f5fb`)
- **Documentation:** `G:\NOT_WINDOWS_V1.2.0_ECU\docs\ECU\`
- **Dev AppData Isolation Plan (for ECU-02+):**
  - Production packaged builds use `%APPDATA%\Lossless Player` (`resolveSafeUserDataPath` in `src/main/utils/user-data-path.ts`).
  - Dev/ECU runs (`isPackaged = false`) use `%APPDATA%\lossless-player` or an explicit `--ecu-dev-profile` / `NOT_ECU_USER_DATA` override so ECU-1.2.0 development builds never mutate production `library.db` or Stable user settings.
  - Packaged ECU QA builds must use a dedicated `NOT_ECU_USER_DATA` or isolated QA directory until `ECU-20` migration UAT.

## 3. Protected UI & Audio Surfaces
- **Focus Vinyl (`ADR-057`):** `VinylTurntable.tsx`, `FocusMinimalLyrics.tsx`, `focus-radial-layout.ts`, `vinyl-geometry.ts` — arc-following layout, typography hierarchy, opacity gradient, tonearm overlap, and geometry are protected.
- **Editorial Playlist Gallery:** `EditorialPlaylistGallery.tsx`, `gallery-motion.ts` — 7-card layout, giant typography, and GPU-composited geometry are protected.
- **Audio Pipeline:** `audio-engine.ts`, `audio-dsp.ts`, `audio-protocol.ts`, `audio-stream-handler.ts`, `alac-decoder.ts`, `not-audio`, `not-windows` — preserve bit depth, sample rate, channel count, WASAPI Shared/Exclusive, and honest `Bit-Perfect` reporting.
