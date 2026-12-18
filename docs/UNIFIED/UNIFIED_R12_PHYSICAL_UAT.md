# UNIFIED_R12_PHYSICAL_UAT.md — NỐT v1.2.0 UNIFIED-UAT-R12

## 1. Artifact
- **Target**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r12\win-unpacked\NOT-UNIFIED-UAT.exe`
- **Launcher**: `Launch-NOT-UNIFIED-UAT.cmd` (isolated `--user-data-dir="%~dp0uat-user-data"`)
- **Checksums**: `SHA256SUMS.txt` verified.

## 2. Physical UAT Checklist for Product Owner
1. **Desktop Mini Player**: Enter Mini Player / Minimize Mode -> confirm dense `HybridWaveformSeekBar` replaces linear slider and inherits effective Main Window theme + accent color.
2. **Orbital Lyrics**: Open Orbital Vinyl + Lyrics -> confirm active lyric text stays crisp (`var(--text-primary)`) and right-side horizontal soundwave attenuates softly behind lyrics.
3. **Google Drive Playback & Metadata**: Connect Google Drive, paste Drive folder URL or ID, scan -> confirm tracks appear in dedicated `Google Drive` source and `Tất cả nguồn`, display embedded/sidecar artwork, play smoothly with seek, and show embedded/sidecar lyrics.
4. **Source-Based Library**: Switch between `Máy tính này`, `Google Drive`, `Connect Host` (LAN/HTTPS/Tunnel badge), and `Tất cả nguồn` -> confirm zero duplicate tracks.
