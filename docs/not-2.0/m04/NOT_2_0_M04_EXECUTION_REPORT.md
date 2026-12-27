# NỐT 2.0 — M04 Execution Report

- **Milestone:** M04 — Rust Library, Storage Migration & Intelligent Playback Domain
- **Execution Mode:** `ANTIGRAVITY_ONLY` (zero Codex invocations)
- **Branch:** `feature/not-2.0-m04-storage-library`
- **Verdict:** `M04_TECHNICAL_PASS_PHYSICAL_PENDING`

## 1. Key Deliverables
1. **Pure-Rust `not-storage` (`native/crates/not-storage`):** `rusqlite 0.32` (`bundled+backup`), `lofty 0.22`, `unicode-normalization`, `walkdir`, `sha2`, `uuid`. Zero `better-sqlite3`, zero Node.js, zero N-API in Tauri runtime.
2. **Real M00 Data Migration:** `882` tracks, `131` albums (`130` named + `1` NULL group), `107` artists, `5` playlists (`93` entries), `3` favorites, `1,129` sessions migrated with `PRAGMA integrity_check = ok` and `0` foreign key violations.
3. **Packaged Reference (`qa/packaged/not-2.0-m04-library-reference/`):**
   - `not-2-m04-library.exe` (`17,482,240` bytes / `16.67 MiB`, SHA-256 `D224703ED5F80417C991827E52AEDB23A9CEF13B44334C8043E85F87512E305A`)
   - `NOT-2.0-M04-Library-x64-setup.exe` (`6,482,727` bytes / `6.18 MiB`, SHA-256 `144F1CDF1BA5BDA04F78907CEAC3A1A186C2F36EA6C60D0362E1CF2747A30908`)
4. **Benchmarks & Regression:** Cold Start median `392.86 ms`, M00-migration Cold Start `523.91 ms`, 10K Vietnamese search `12.74 ms`, all workspace/Tauri/lint/parity tests PASS, `10/10` real-data WebView2 screenshots PASS, and all 6 protected baseline hashes/refs untouched.
