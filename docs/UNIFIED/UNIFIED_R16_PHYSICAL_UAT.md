# UNIFIED_R16_PHYSICAL_UAT.md — NỐT v1.2.0 UNIFIED-UAT-R16 (PRE-STABLE)

## 1. Artifact
- **Executable**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r16\win-unpacked\NOT-UNIFIED-UAT.exe`
- **Launcher**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r16\Launch-NOT-UNIFIED-UAT.cmd`
- **SHA-256**:
  - `NOT-UNIFIED-UAT.exe`: `7d9599d69a3991c647becc29140ebe47afc25d6a31cd1fd80fa37011e6c19233`
  - `app.asar`: `d4000c4b97a160ec938f0efd5a66c32455d2f7dcb5dcb54db30b5f67c20ead53`
  - `resources/nrc04/addon.node`: `52aca764c1b68d287d653933fab6e1595f46354276a5c60304561c60eb5bdd5c`

## 2. Pre-Stable Physical UAT-R16 Checklist
1. Re-verify all 12 R15 criteria (Desktop Mini Player waveform, live emphasis, Pure Audio static waveform, Google Drive playback/transitions/artwork/lyrics, Source Hub, Download Manager, zero `CHILD_PROCESS_GONE` spam).
2. Verify smooth modal/pill transitions (`DownloadDestinationModal`, `DownloadManagerModal`, `LibrarySourceHub`) and responsive behavior across window sizes.
3. Optional 60-minute local + Google Drive continuous playback soak & multi-window Mini Player open/close endurance check before Stable Release Gate.
