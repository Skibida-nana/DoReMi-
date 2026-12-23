# NOT_IUR_RELEASE_READINESS_MATRIX.md — Ma trận Sẵn sàng Phát hành (v1.2.0 WSP)

| Tiêu chí Release Gate | Trạng thái | Bằng chứng |
| :--- | :--- | :--- |
| Baseline & Source Provenance (`R19 + IUR + FSR`) | **PASS** | Nhánh `feature/not-v1.2.0-unified-iur`, `build-provenance.json`, `NOT_V1.2.0_RELEASE_MANIFEST.json` |
| TypeScript `npm run lint` | **PASS** | `tsc --noEmit` exit 0 |
| Production Build (`main` + `nrc04` + `preload` + `renderer`) | **PASS** | `npm run build` + `verify-build.mjs` exit 0 |
| Rust Native Core (`cargo test --locked`) | **PASS** | `native/Cargo.toml` PASS |
| Full Electron Regression (`495` tests, FFmpeg 9.1) | **481 PASS / 0 FAIL / 14 SKIP** | `21.65s`, exit 0 (`14 SKIP` thuộc Tauri experimental ngoài phạm vi Windows Electron) |
| Release Preflight + Packaged Smoke (`v1.2.0`) | **PASS** | `release-preflight.mjs --version 1.2.0 --channel stable --smoke` PASS (`682 ms`) |
| Promoted Stable Artifacts (`release/v1.2.0/`) | **PASS** | Exact SHA-256 copy từ `release/v1.2.0-not-final-stable-candidate/` (không rebuild) |
| Product Owner Final Physical UAT (`v1.2.0`) | **39 PASS / 0 FAIL / 0 NOT_RUN** | `PRODUCT_OWNER_FINAL_UAT_PASS` (2026-12-18) |
| Windows Authenticode Code Signing & Publisher Auth | **LIMITATION (`UNSIGNED_BUILD`)** | SHA-512 + HTTPS GitHub verified (không đồng nhất với publisher signature) |
| Download Recovery | **LIMITATION** | Restart + retry có giới hạn (không true byte-offset HTTP resume) |
| Hardware DAC / WASAPI Exclusive Bit-Perfect | **NOT_RUN** | Chưa kiểm thử trên DAC rời vật lý |
