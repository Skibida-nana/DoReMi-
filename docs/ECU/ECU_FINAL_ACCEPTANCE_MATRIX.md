# ECU_FINAL_ACCEPTANCE_MATRIX.md — ECU-01 through ECU-19

| Phase | Scope | Status | Evidence / Notes |
|---|---|---|---|
| ECU-01 | Research & Architecture | `OWNER_ACCEPTED` | Approved PO gate (26/26) |
| ECU-02 + FIX1 | Listening History & Packaging | `OWNER_ACCEPTED` | `v11` schema, `VACUUM INTO`, clean staging |
| ECU-03..07 | Motion System & Adaptive Engine | `OWNER_ACCEPTED` (`UI_POLISH_DEFERRED`) | UAT-02 accepted functionally |
| ECU-08..11 | Statistics, Recap, Archive & Export | `OWNER_ACCEPTED` | UAT-03 21/21 PASS |
| ECU-12 | Google Drive Feasibility | `PASS` (`LIVE_PENDING_OWNER_AUTH`) | API v3, PKCE S256, `ECU_GOOGLE_DRIVE_OWNER_SETUP_VI.md` |
| ECU-13 | Cloud Authentication | `PASS` (`MOCK_PROVIDER_VERIFIED`, `LIVE_GOOGLE_AUTH_NOT_RUN`) | `tests/ecu12-17-cloud-drive.test.ts` |
| ECU-14 | Cloud Library & SQLite v12 | `PASS` (`MOCK_PROVIDER_VERIFIED`) | Migration v12, cycle-safe scan, `changes.list` |
| ECU-15 | Cloud Audio & Range Transport | `PASS` (`MOCK_PROVIDER_VERIFIED`) | `lossless-media://gdrive-track/...`, SHA-256 parity |
| ECU-16 | Cloud Cache & Offline Music | `PASS` (`MOCK_PROVIDER_VERIFIED`) | LRU eviction, MD5 check, pinned offline protection |
| ECU-17 | Unified Cloud Integration | `PASS` (`MOCK_PROVIDER_VERIFIED`) | Unified Library, `AudioEngine`, Listening History, Recap |
| ECU-18 | Optimization & Profiling | `PASS` (measured Node/build; live 30m soak `NOT_RUN`) | `100k` Recap `404.44ms`, `10k` search `29.10ms` |
| ECU-19 | Final Regression & Candidate | `PASS` (Tauri PoC `OUT_OF_SCOPE`; 3 Rust `IGNORED`) | `53/53` Node PASS, `32/32` Rust PASS, `lint` & `build` PASS |
