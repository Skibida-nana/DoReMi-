# NVE_TEST_EVIDENCE.md — Automated Verification Ledger

## NVE-IMP-05-FIX5 Consolidated (`2026-12-17`, Branch `feature/nve-now-playing-redesign`)

| Check | Command | Result | Details |
|---|---|---|---|
| TypeScript Lint | `npm run lint` | **PASS** | 0 errors |
| Production Build | `npm run build` | **PASS** | Main + Preload + Renderer verified |
| 5 Baseline Vinyl/Lyrics Files | `npx tsx --test ...` | **PASS** | `28 PASS / 0 FAIL` |
| NVE FIX5 + Gallery + Fidelity + Playback + Circular Progress | `npx tsx --test ...` | **PASS** | `34 PASS / 0 FAIL` |
| **Combined Automated Total** | — | **PASS** | **62 PASS / 0 FAIL** |
| Physical UAT-R6 | — | **NOT_RUN** | Awaiting Product Owner testing |

## NVE-IMP-05-FIX6 (`2026-12-17`, Branch `feature/nve-now-playing-redesign`, Target `UAT-R7`)

| Check | Command | Result | Details |
|---|---|---|---|
| TypeScript Lint | `npm run lint` | **PASS** | 0 errors |
| Production Build | `npm run build` | **PASS** | Main + Preload + Renderer verified |
| NVE + Focus + Gallery Suites | `npx tsx --test tests/nve-imp02-foundation.test.ts tests/nve-imp03-04-integration.test.ts tests/phase4-adaptive-vinyl-typography.test.ts tests/phase44-polish-shuffle-queue-overlay.test.ts tests/phase667-fix3-focus-vinyl-ui.test.ts tests/phase667-fix4-r3-lyrics-layout.test.ts tests/editorial-gallery-motion.test.ts` | **PASS** | `36 PASS / 0 FAIL` |
| Fidelity + Circular Progress + Playback + Diagnostics | `npx tsx --test tests/audio-fidelity-audit.test.ts tests/circular-progress.test.ts tests/phase2-playback-queue.test.ts tests/phase667-fix4-playback-diagnostics.test.ts` | **PASS** | `31 PASS / 0 FAIL` |
| **Combined Automated Total** | — | **PASS** | **67 PASS / 0 FAIL** |
| Packaged Smoke (`UAT-R7`) | `DOREMI_SMOKE=1 release/nve-imp05-fix6-uat-r7/win-unpacked/NOT-NVE-UAT.exe` | **PASS** | `SMOKE_EXIT=0` |
| Physical UAT-R7 | — | **NOT_RUN** | Awaiting Product Owner testing |

## NVE-IMP-05-FIX7 (`2026-12-17`, Branch `feature/nve-now-playing-redesign`, Target `UAT-R8`)

| Check | Command | Result | Details |
|---|---|---|---|
| TypeScript Lint | `npm run lint` | **PASS** | 0 errors |
| Production Build | `npm run build` | **PASS** | Main + Preload + Renderer verified |
| NVE + Focus + Gallery Suites | `npx tsx --test tests/nve-imp02-foundation.test.ts tests/nve-imp03-04-integration.test.ts tests/phase4-adaptive-vinyl-typography.test.ts tests/phase44-polish-shuffle-queue-overlay.test.ts tests/phase667-fix3-focus-vinyl-ui.test.ts tests/phase667-fix4-r3-lyrics-layout.test.ts tests/editorial-gallery-motion.test.ts` | **PASS** | `37 PASS / 0 FAIL` |
| Fidelity + Circular Progress + Playback + Diagnostics | `npx tsx --test tests/audio-fidelity-audit.test.ts tests/circular-progress.test.ts tests/phase2-playback-queue.test.ts tests/phase667-fix4-playback-diagnostics.test.ts` | **PASS** | `31 PASS / 0 FAIL` |
| **Combined Automated Total** | — | **PASS** | **68 PASS / 0 FAIL** |
| Packaged Smoke (`UAT-R8`) | `DOREMI_SMOKE=1 release/nve-imp05-fix7-uat-r8/win-unpacked/NOT-NVE-UAT.exe` | **FAIL** | `SMOKE_TIMEOUT` at 15s |
| Physical UAT-R8 | — | **NOT_RUN** | Awaiting Product Owner testing |
