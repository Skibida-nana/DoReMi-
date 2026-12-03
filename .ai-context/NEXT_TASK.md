# NEXT_TASK.md — Bộ nhớ tiếp nối công việc

- **Active Task:** `NOT-WINDOWS-STABLE-FINALIZATION` · **COMPLETED (`PRIVATE_UNSIGNED_V1_0_0_READY` · `PUBLIC_SIGNING_PENDING`)**
- **Last Updated:** 2026-12-03
- **Previous Checkpoint:** `PRODUCT_OWNER_UAT_PASS` (`1.0.0-rc.9` / `not-final-rc-20261203`, 40/40 PASS)
- **Target Release:** `NỐT` Windows `v1.0.0` (`release/v1.0.0/`, `com.losslessplayer.desktop`, `%APPDATA%\Lossless Player`, SQLite `v10`, Electron `45.4.1`)
- **Completed Gates:**
  1. **Audio Fidelity Audit:** `PASS` (`tests/audio-fidelity-audit.test.ts` + `tests/phase63-remote-playback-e2e.test.ts` `5/5 PASS`), báo cáo tại [`docs/audio/NOT_AUDIO_FIDELITY_REPORT.md`](../docs/audio/NOT_AUDIO_FIDELITY_REPORT.md) (`BIT_PERFECT_NOT_VERIFIED`, `EXISTING_AUDIO_OUTPUT_LIMITATION`).
  2. **Windows Brand Icon Unification:** `PASS` (`electron-builder.yml` + `src/main/services/system-appearance-service.ts`, `icon-256.png` & `tray.png` có trong `release/v1.0.0/win-unpacked/resources/`).
  3. **Code Signing Preparation:** `NOT_SIGNED` / `SIGNING_READY` / `PUBLIC_SIGNING_PENDING` (`CodeSigningCertCount=0`), hướng dẫn tại [`docs/release/NOT_CODE_SIGNING_GUIDE.md`](../docs/release/NOT_CODE_SIGNING_GUIDE.md).
  4. **Full Regression (`v1.0.0`):** `lint` PASS, `build` PASS, `docs:sync -- --check` PASS, `codecs:verify` PASS, `smoke:electron` PASS, Node `334 PASS / 0 FAIL / 8 SKIP`, Electron `334 PASS / 0 FAIL / 8 SKIP` (FFmpeg 9.1), packaged `NỐT.exe` smoke PASS (`packaged=true`).
  5. **Release Artifacts:** `release/v1.0.0/` (`NOT-1.0.0-x64-setup.exe`, `NOT-1.0.0-x64-portable.exe`, `NOT-1.0.0-x64-portable.zip`, `SHA256SUMS.txt`). `release/v1.0.0-rc.9-not-final-uat/` preserved untouched.
- **Future Backlog (Post-v1.0.0, outside Feature Freeze):**
  - Public Authenticode code signing once EV/OV certificate or Azure Trusted Signing is provisioned.
  - Native WASAPI Exclusive / ASIO backend (hardware Bit-Perfect audio output).
  - Android Client adaptive UI & Server/Connect minimalist polish (`UI-BACKLOG-03`, `UI-BACKLOG-04`).
- **Next Valid Action:** Product Owner có thể dùng ngay bộ cài `release/v1.0.0/` cho sử dụng cá nhân/nội bộ (kiểm tra `SHA256SUMS.txt`), hoặc cấp chứng thư Authenticode theo [`NOT_CODE_SIGNING_GUIDE.md`](../docs/release/NOT_CODE_SIGNING_GUIDE.md) để ký phát hành công khai.
