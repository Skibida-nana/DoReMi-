# ECU_MASTER_ROADMAP.md — NỐT v1.2.0 (Experience & Cloud Update)

| ID | Phase | Scope | Dependencies | Status |
|---|---|---|---|---|
| ECU-01 | Research & Architecture | Audit, research, architecture, requirements, baselines | Windows v1.1.0 (`ab1f5fb`) | `COMPLETED` |
| ECU-02 | Listening History Foundation | `v11` schema, event model, persistence, migration, playback instrumentation | ECU-01 | `OWNER_ACCEPTED_UAT_01` |
| ECU-02-FIX1 | Packaging & Suite Recovery | `dijkstrajs` clean staging, `BIA-01.5`/v11 test fixes, perf benchmark | ECU-02 | `OWNER_ACCEPTED_UAT_01` |
| ECU-03 | Motion Foundation | Motion tokens, easing/duration presets, 5-mode Adaptive Motion + ADPO | ECU-02-FIX1 | `OWNER_ACCEPTED_UAT_01` |
| ECU-04 | Micro-interactions | Buttons, toggles, sliders, cards, Mini Player controls | ECU-03 | `OWNER_ACCEPTED_UAT_01` |
| ECU-05 | Navigation & Transitions | Pages, sidebar, menus, dropdowns, dialogs | ECU-03 | `OWNER_ACCEPTED_UAT_02_UI_POLISH_DEFERRED` |
| ECU-06 | Player Experience | Artwork crossfades, Focus Vinyl polish, lyrics, Mini Player | ECU-03, ECU-05 | `OWNER_ACCEPTED_UAT_02_UI_POLISH_DEFERRED` |
| ECU-07 | Adaptive Motion | 5-mode engine (`Auto/Full/Balanced/Lite/Reduced`), ADPO/IRO hooks | ECU-03..06 | `OWNER_ACCEPTED_UAT_02_UI_POLISH_DEFERRED` |
| ECU-08 | Statistics Engine | Accurate listening metrics, Audiophile metrics, streak/session aggregation | ECU-02 | `OWNER_ACCEPTED_UAT_03` |
| ECU-09 | Recap Engine | Monthly, Seasonal, Yearly, Custom Recap & Listening Personality | ECU-08 | `OWNER_ACCEPTED_UAT_03` |
| ECU-10 | Recap Experience | Full-screen editorial storytelling (`YOUR YEAR IN MUSIC`) | ECU-03, ECU-09 | `OWNER_ACCEPTED_UAT_03` |
| ECU-11 | Recap Export | Posters (9:16, 1:1, 16:9 PNG), generated playlists, archive | ECU-09, ECU-10 | `OWNER_ACCEPTED_UAT_03` |
| ECU-12 | Google Drive Feasibility | GCP setup, PKCE loopback OAuth PoC, `alt=media` Range PoC | ECU-01, PO GCP Setup | `TECHNICALLY_COMPLETE_AWAITING_FINAL_UAT` |
| ECU-13 | Cloud Authentication | Account management, `safeStorage` token lifecycle, disconnect/reconnect | ECU-12 | `TECHNICALLY_COMPLETE_AWAITING_FINAL_UAT` |
| ECU-14 | Cloud Library | Folder discovery, `changes.list` sync, metadata, artwork, LRC | ECU-13 | `TECHNICALLY_COMPLETE_AWAITING_FINAL_UAT` |
| ECU-15 | Cloud Audio | Streaming (`lossless-media://gdrive-track/...`), native decode, seek, retry | ECU-13, ECU-14 | `TECHNICALLY_COMPLETE_AWAITING_FINAL_UAT` |
| ECU-16 | Cloud Cache | Partial/offline disk cache, LRU eviction, storage reporting | ECU-15 | `TECHNICALLY_COMPLETE_AWAITING_FINAL_UAT` |
| ECU-17 | Unified Integration | Unified Library (`gdrive:<fileId>`), Queue, Playlist, Recap integration | ECU-02, ECU-14..16 | `TECHNICALLY_COMPLETE_AWAITING_FINAL_UAT` |
| ECU-18 | Optimization | CPU, GPU, RAM, network, storage, power profiling | ECU-07, ECU-11, ECU-17 | `TECHNICALLY_COMPLETE_AWAITING_FINAL_UAT` |
| ECU-19 | Regression & Physical UAT | Automated suites + Physical UAT on Windows | ECU-18 | `TECHNICALLY_COMPLETE_AWAITING_FINAL_UAT` |
| ECU-20 | Stable Release | Packaging (`v1.2.0`), migration verification, release docs | ECU-19 | `NOT_STARTED` |
