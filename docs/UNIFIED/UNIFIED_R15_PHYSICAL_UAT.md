# UNIFIED_R15_PHYSICAL_UAT.md — NỐT v1.2.0 UNIFIED-UAT-R15

- **Date**: 2026-12-17
- **Result**: **PRODUCT_OWNER_UAT_PASS (`12 PASS / 0 FAIL / 0 NOT_RUN`)**
- **Tested Artifact**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r15\win-unpacked\NOT-UNIFIED-UAT.exe`
  - `NOT-UNIFIED-UAT.exe` SHA-256: `3abe27696e058df47123e0b3eef63fe99ad6902e800705fce0ac1c843dd0c5db`
  - `app.asar` SHA-256: `9fee140a78645f8a0c122bcd3af9195ccbf15b7b29850cd4635dab2a7079b861`
  - `resources/nrc04/addon.node` SHA-256: `52aca764c1b68d287d653933fab6e1595f46354276a5c60304561c60eb5bdd5c`

## Verified Checklist (12/12 PASS)
1. [PASS] Mini Player displays waveform bars with varying heights.
2. [PASS] Waveform responds to music.
3. [PASS] Pause preserves the waveform silhouette.
4. [PASS] Track changes update waveform correctly.
5. [PASS] Pure Audio preserves static waveform.
6. [PASS] Google Drive playback remains as fast as R14.
7. [PASS] Google Drive track transitions remain smooth.
8. [PASS] Google Drive displays artwork when the original file contains artwork.
9. [PASS] Google Drive displays lyrics when the original file contains lyrics.
10. [PASS] No observed repeated `CHILD_PROCESS_GONE` spam.
11. [PASS] Source Hub and Download Manager show no observed regression.
12. [PASS] Previously approved interfaces remain preserved.
