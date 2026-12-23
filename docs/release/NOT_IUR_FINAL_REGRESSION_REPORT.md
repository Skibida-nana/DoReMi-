# NOT_IUR_FINAL_REGRESSION_REPORT.md — Báo cáo Hồi quy Cuối cùng (IUR-R02)

**Commit base:** `f44049f` (`feature/nve-now-playing-redesign`)  
**Runtime chính thức:** Electron `45.4.1` · Node `v26.13.1` (host) · FFmpeg `9.1` (`DOREMI_REAL_FFMPEG_DIR`)

| Bộ kiểm thử | Lệnh chạy | Tổng file | Tổng test | PASS | FAIL | SKIP | Exit Code | Thời gian |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Full Electron Regression** | `npm run test:electron` | 111 | 442 | **428** | **0** | 14 | **0** | 24.63s |
| **TypeScript Lint** | `npm run lint` | — | — | **PASS** | 0 | — | **0** | 2.04s |
| **Production Build** | `npm run build` | — | — | **PASS** | 0 | — | **0** | ~0.6s |
| **Docs Sync** | `npm run docs:sync -- --check` | — | — | **PASS** | 0 | — | **0** | ~0.5s |
| **Codecs Verify** | `npm run codecs:verify` | — | — | **PASS** | 0 | — | **0** | ~0.5s |
| **Dev Electron Smoke** | `npm run smoke:electron` | — | — | **PASS** | 0 | — | **0** | ~1.3s |
| **Release Preflight + Packaged Smoke (`1.2.0-dev.1..3`)** | `node scripts/iur/release-preflight.mjs --smoke` | 3 builds | 3 | **3** | 0 | — | **0** | ~6.6s |
| **6 Node Slow E2E Files (Host Node v26.13.1)** | `node scripts/run-tests-node.mjs <file>` | 6 | 28 | **28** | **0** | 0 | **0** | 4.86s–20.58s/file |

## Kết luận điều tra 6 Node Timeout (IUR-R02-02)
- Cả 6 file (`phase612-remote-playback-e2e`, `phase63-remote-playback-e2e`, `phase64-playback-handover-e2e`, `phase65-physical-uat-regressions`, `phase667-fix4-r3-lyrics-layout`, `phase667-fix4-transition-and-warmup`) đều **PASS 100%** khi chạy riêng trên Host Node v26.13.1 và **PASS 100%** trong `npm run test:electron`. Nguyên nhân trước đó vượt 45s là do chạy gộp 30 file cùng lúc vượt deadline 45s của batch harness, **không phải treo hay rò rỉ tài nguyên**.
- **Runtime chính thức cho CI & Full Regression:** `npm run test:electron` (khớp 100% ABI `better-sqlite3` của Electron `45.4.1`).
