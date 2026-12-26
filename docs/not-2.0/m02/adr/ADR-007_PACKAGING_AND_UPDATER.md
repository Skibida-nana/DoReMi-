# ADR-007: Windows Packaging, WebView2 Distribution & Signed Updater / Delta Feasibility

- **Status:** Accepted for Packaging; **Delta Updater Design Exception Flagged for M09 Owner Review**
- **Date:** 2026-12-26
- **Gate:** G02

## 1. Context
Windows `v1.2.0` ships NSIS installer (`129.64 MiB`), portable `.exe`/`.zip`, and `ControlledNsisUpdater` (`electron-updater` + `.blockmap` differential updates achieving ~95% bandwidth savings on 130 MiB Electron releases, SHA-512 verification, `dev`/`beta`/`stable` channel isolation, and playback-active deferral). Moving to Tauri 2 radically changes package size and update mechanics.

## 2. Alternatives Considered
1. **Tauri 2 NSIS Bundler + Portable Standalone Zip + `tauri-plugin-updater` (Ed25519 Signed Full Updates) with Optional M09 Delta Layer (`bsdiff`/`zstd` patch)** *(Chosen Strategy)* — verify exact bandwidth economics because a Tauri NSIS installer is ~7–12 MiB total (comparable to an Electron `.blockmap` delta of ~6 MiB!).
2. **Stock `tauri-plugin-updater` Full-Only Without Evaluating Delta** — rejected as silent assumption; Owner's previous incremental/delta requirement must be addressed transparently with evidence.
3. **MSI (WiX) Only** — rejected; NSIS is smaller, supports `currentUser` non-admin installs, preserves `deleteAppDataOnUninstall = false` hooks, and integrates cleanly with Tauri updater.

## 3. Evidence (M02-R07 Packaged Artifact Verification)
- **Built & Verified Artifacts (`qa/packaged/not-2.0-m02-tauri-poc/`):**
  - `not-2-m02-poc.exe`: **`16.15 MiB`** (`16,935,424 B`, SHA-256 `7CBD923A...5AC8B37C3`) — single self-contained native binary (portable-ready!).
  - `NOT-2.0-M02-POC-x64-setup.exe` (NSIS x64, `embedBootstrapper` for WebView2): **`6.29 MiB`** (`6,590,701 B`, SHA-256 `E926EDCE...AD2936B`).
- **Dependency Audit:** `0` Electron DLLs, `0` `node.exe`, `0` `addon.node`, `0` FFmpeg binaries/dev paths; passed stripped-`PATH` (`C:\Windows\System32;C:\Windows`) smoke test with zero dev server.
- **WebView2 Runtime:** Pre-installed on Windows 11 (`159.0.4402.78` verified on host); `webviewInstallMode: "embedBootstrapper"` handles legacy Windows 10 machines cleanly (~1.8 MiB overhead included inside the `6.29 MiB` setup!).
- **Tauri Updater Reality Check (Verified against official Tauri 2 docs):**
  - `tauri-plugin-updater` natively supports **Ed25519 (`minisign`) cryptographic signatures**, custom release JSON manifests on **GitHub Releases**, channel URL routing (`dev`/`beta`/`stable`), and fails closed on tampered signature.
  - **CRITICAL HONEST FINDING:** Stock `tauri-plugin-updater` downloads the **full signed NSIS installer** per release and does **NOT** include built-in `.blockmap` HTTP Range differential patching like `electron-updater`.
  - **Bandwidth Economics:** Because NỐT 2.0 Tauri NSIS full installer is projected at **`~8–12 MiB`** (compared to Electron's `130 MiB` full / `6 MiB` delta), a signed full Tauri update is already **~90% smaller than Electron full** and within `2–6 MiB` of an Electron delta. If strict binary delta (`<2 MiB`) is still required by Product Owner, a custom Rust `bsdiff`/`zstd` patcher (signed manifest + SHA-256 pre/post verification + explicit user consent fallback to full installer) can be added in M09.

## 4. Decision
1. Ship **NSIS x64 (`currentUser`, `deleteAppDataOnUninstall = false` custom NSIS hook)** + **Portable `.zip`** using Tauri 2 bundler with `embedBootstrapper` WebView2 mode.
2. Adopt **Ed25519 signed updates via GitHub Releases** (`tauri-plugin-updater` architecture) with separate keys for Updater Ed25519 vs Windows Authenticode (still `UNSIGNED_BUILD` until EV/OV or Azure Trusted Signing is provisioned) vs Android APK keystore.
3. Present two explicit M09 Updater options to Product Owner at G02/M09:
   - **Option U-A (Recommended):** Signed full Tauri NSIS updates (~8–12 MiB total download, Ed25519 verified, channel isolation, playback-safe defer, explicit rollback backup) — zero delta-patcher complexity.
   - **Option U-B (Strict Delta):** Custom signed Rust `zstd`/`bsdiff` binary patcher reconstructing the NSIS payload (~1.5–3 MiB download) with automatic consent-gated fallback to signed full installer.

## 5. Rationale
Honest engineering: never claim stock `tauri-plugin-updater` provides `.blockmap` deltas when it does not, while highlighting the massive natural footprint reduction (`129.6 MiB → 6.29 MiB` POC).

## 6. Consequences
- **Positive:** >90% smaller installer downloads, single-file portable executable, zero ASAR/junction packaging failures (`M01-R11-PKG-001` eliminated permanently).
- **Trade-off:** One-time migration installer from Electron v1.2.0 → NỐT 2.0 Tauri cannot use Electron `.blockmap`; must use signed full installer + safe first-run DB import.

## 7. Migration Path (M09)
1. Add custom NSIS uninstall hook guaranteeing `%LOCALAPPDATA%\NOT-2.0` and `%APPDATA%\Lossless Player` user data are NEVER deleted on uninstall.
2. Implement `dev`/`beta`/`stable` GitHub Release JSON manifest generator + Ed25519 signing CI workflow + `WhatsNewModal` integration.
3. Execute clean Windows VM install/uninstall, portable launch, signed update `rcA → rcB`, tampered-signature rejection, and v1.2.0 rollback verification.

## 8. Risks
- **Windows SmartScreen (`UNSIGNED_BUILD`):** Unchanged from v1.2.0 until Authenticode cert / Azure Trusted Signing is configured.
- **Offline Win10 without WebView2:** `embedBootstrapper` needs internet on bare Win10; offer optional offline WebView2 evergreen installer note for air-gapped Win10 systems.

## 9. Rollback Strategy
NỐT 2.0 uses a separate AppIdentifier and profile directory from `v1.2.0` (`com.losslessplayer.desktop` / `%APPDATA%\Lossless Player`), allowing safe side-by-side coexistence and zero-data-loss rollback.

## 10. Acceptance Criteria (M09)
- Clean NSIS install/uninstall leaves user DB intact, portable zip runs off USB/stripped PATH with 0 Node/Electron/FFmpeg deps, signed update passes `rcA → rcB`, tampered `.sig` rejected fail-closed, and playback-active defer works.
