# ECU_UAT_MATRIX.md — Physical UAT & Regression Matrix

| ID | Scenario | Target Phase | Verification Type | Status |
|---|---|---|---|---|
| UAT-01 | Local FLAC 16/44.1, 24/96, 24/192, ALAC, WAV playback uninterrupted during UI animations | ECU-06, ECU-19 | Physical UAT + Automated | `NOT_RUN` |
| UAT-02 | Focus Vinyl resting geometry, tonearm, radial lyrics, opacity identical to `v1.1.0` | ECU-06, ECU-19 | Physical UAT | `NOT_RUN` |
| UAT-03 | Editorial 7-card Gallery layout & typography unchanged | ECU-05, ECU-19 | Physical UAT | `NOT_RUN` |
| UAT-04 | Remote HTTPS & LAN playback stability + listening history attribution | ECU-02, ECU-19 | Physical UAT + Automated | `NOT_RUN` |
| UAT-05 | NỐT Recap storytelling (`2026`), Audiophile Recap, PNG poster export (9:16, 1:1, 16:9) | ECU-10, ECU-11, ECU-19 | Physical UAT | `NOT_RUN` |
| UAT-06 | Google Drive System Browser PKCE login, folder scan, FLAC streaming, seek, offline download | ECU-12..17, ECU-19 | Physical UAT | `NOT_RUN` |
| UAT-07 | Vietnamese Unicode, themes, custom backgrounds, playlists, and settings survive `v10 → v11 → v12` | ECU-02, ECU-14, ECU-19 | Physical UAT + Automated | `NOT_RUN` |
| UAT-08 | Stable `v1.1.0` (`%APPDATA%\Lossless Player`) & Android (`G:\NOT-Android`) untouched during dev | ECU-01..19 | Automated + Audit | `PASS` (ECU-01) |
