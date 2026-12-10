# ACRA_COORDINATION.md — NRC-13 Autonomous Antigravity × Codex Coordination

- **Workstream:** `NRC-13 — ACRA (Audio Conversion & Research Analysis)`
- **Mode:** `AUTONOMOUS_ANTIGRAVITY_CODEX_COLLABORATION`
- **Primary Orchestrator:** Antigravity
- **Native Technical Lead:** Codex (`codex exec`)
- **Branch / Base:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)
- **Prior Baseline:**
  - `NRC_12_PHYSICAL_UAT_PENDING` (`ISDE_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`, `NOT NRC-12 ISDE Experimental.exe` SHA-256 `F98A508E896AC0521ED0310C8445C7288AA907EF77E7F182ABEE7224676153AC` verified)
  - `ADPO_PRODUCT_OWNER_UAT_PASS_WITH_OPEN_ITEMS` (`26 PASS / 0 FAIL / 4 N/A / 0 NOT_RUN`)
  - `NALI_UAT_FIX1_PRODUCT_OWNER_PASS` (`12/12`)
  - `HARDWARE_BIT_PERFECT_NOT_VERIFIED`
  - `D13`: Defer advanced Converter/Analyzer UI (preserved until Product Owner decision)
  - Android: `PAUSED — DO NOT MODIFY`

## Ownership Matrix (Single-Writer Boundaries)

| Owner | Scope | Files |
| :--- | :--- | :--- |
| **Codex** (`ACRA-NATIVE-POC`) | Rust offline decoder reuse, Native Rust Converter PoC (WAV/FLAC), Native Rust Analyzer PoC (Sample/True Peak, RMS, Crest, DC, Clipping, BS.1770 Loudness, FFT Spectrum, STFT Spectrogram), numerical & malformed-input tests, Native vs reference benchmark | `native/crates/not-audio/**`, `docs/native-core/NRC_13_ANALYZER_ALGORITHM_REPORT.md`, `qa/logs/acra/native-*.json` |
| **Antigravity** (`ACRA-ORCHESTRATION-AND-BENCH`) | Existing tools audit, Codec matrix & license review, FFmpeg vs Native benchmark, IRO/ADPO offline job coordinator PoC, isolated diagnostic CLI (`qa/experiments/nrc13-acra/`), minimal UI integration concepts, full regression, `ACRA_OWNER_REVIEW.md`, `.ai-context/*` | `docs/native-core/ACRA_OFFLINE_AUDIO_CONTRACT.md`, `docs/native-core/NRC_13_*.md` (non-algorithm), `scripts/nrc13/**`, `tests/nrc13-*.test.ts`, `qa/experiments/nrc13-acra/**`, `.ai-context/**` |

## Rules
- **Offline cargo:** Use `cargo +1.100.1 ... --offline --locked` (zero new uncached Cargo crates).
- **No Production UI / Sidebar / Connect Changes:** Keep D13 deferred; keep `--nrc13-acra` / PoC tools strictly isolated.
- **No Source Mutation:** Never modify original audio files or user library DB during tests.
