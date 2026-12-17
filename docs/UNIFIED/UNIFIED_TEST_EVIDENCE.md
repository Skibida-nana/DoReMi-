# UNIFIED_TEST_EVIDENCE.md

- **TypeScript Lint (`npm run lint`)**: **PASS** (0 errors)
- **Production Build (`npm run build`)**: **PASS** (`[verify-build] OK`)
- **Unified Node/TSX Suites (`npx tsx --test` across 20 files)**: **97 PASS / 0 FAIL**
  - NVE + Baseline + Fidelity + Playback + Circular Progress (`11` files): `69 PASS / 0 FAIL`
  - ECU Drive + Recap + Motion + DB (`9` files): `28 PASS / 0 FAIL`
- **Rust Tests (`cargo test`)**: **NOT_RUN** (`cargo` CLI not in PATH; Native Rust Core unmodified)
- **Packaged Smoke (`UAT-R9`, `DOREMI_SMOKE_TEST=1`)**: **FAIL** (`SMOKE_TIMEOUT` at 25s; `smoke-result.json` not emitted)
- **Live Google Drive OAuth & Physical Audio Output**: **NOT_RUN** (requires interactive Product Owner authorization & physical hardware)
- **Physical UAT-R9**: **NOT_RUN** (awaiting Product Owner inspection)
