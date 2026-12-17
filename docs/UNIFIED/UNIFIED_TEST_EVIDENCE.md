# UNIFIED_TEST_EVIDENCE.md

- **TypeScript Lint (`npm run lint`)**: **PASS** (0 errors)
- **Production Build (`npm run build`)**: **PASS** (`[verify-build] OK`)
- **Unified Node/TSX Suites (`npx tsx --test` across 20 files)**: **98 PASS / 0 FAIL**
- **Native Rust Core (`cargo test --locked`)**: **32 PASS / 0 FAIL / 3 IGNORED**
- **Packaged Dependency Closure (`verify-packaged-deps.mjs`, `cwd: C:\Windows`)**: **PASS** (`PACKAGED_DEPS_OK qrLen=1398`)
- **Packaged Smoke (`UAT-R11`, `DOREMI_SMOKE_TEST=1`, `cwd: C:\Windows`)**: **PASS** (`SMOKE_EXIT=0`, `DURATION_MS=887`, `"ok": true`)
- **Normal Interactive Launch (`UAT-R11`, `cwd: C:\Windows`)**: **PASS** (`TITLE=NỐT`, clean close)
- **Live Google Drive OAuth, 60s Continuous Audio Capture & Physical UAT-R11**: **NOT_RUN** (awaiting Product Owner inspection)
