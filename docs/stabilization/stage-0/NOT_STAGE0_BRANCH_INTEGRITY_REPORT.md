# NỐT — STAGE 0 BRANCH INTEGRITY REPORT

- **Stage:** Stage 0 (`FEATURE_FREEZE_ACTIVE — STABILIZATION_MODE`)
- **Date:** 2026-12-26
- **Codex Independent Verification:** Session `01a2b151-70b6-7c20-ab71-7aa056dde55a` (`CONFIRMED` ancestry, zero code-file overlap, and direct-merge R19 regression risk)

---

## 1. Verified Git Ancestry & Merge-Base Proof (`G:\Source code DoReMi`)

```text
daf0901  (tag: v1.2.0, release/windows-v1.2.0)  [PO-approved Windows Stable v1.2.0, 39/39 PASS]
  │
  ├──▶ 354b545 ─▶ f9b0ff6 ─▶ 1f62719 (feature/not-v1.2.0-unified-iur) [CI & native verification sync]
  │
  └──▶ c8bcf45 (origin/feature/not-immersive-playback-2.0) [IPX 2.0 UI — CANCELLED BY PO, 78 files]
         │
         └──▶ 2f2b9dd (feature/not-immersive-playback-2.0) [Native Analyzer per-task cancel/progress fix, 8 files]
                │
                └──▶ d6fd3fb (feat/windows-host-v2.0-cross-platform) [Windows Host v2.0 core, 28 files]
                       │
                       └──▶ [5 Uncommitted Working-Tree Files] (waveform endpoint + .ai-context/*)
```

### Exact Merge-Base Verification
- `git merge-base release/windows-v1.2.0 feature/not-immersive-playback-2.0` = **`daf090173104ec2b513994eafcfd6d4a78d41f42`**
- `git merge-base release/windows-v1.2.0 feat/windows-host-v2.0-cross-platform` = **`daf090173104ec2b513994eafcfd6d4a78d41f42`**
- `git merge-base feature/not-immersive-playback-2.0 feat/windows-host-v2.0-cross-platform` = **`2f2b9dd6c2fa65f1d7d19e1193737968ec312ba2`**
- `feature/not-v1.2.0-unified-iur` (`1f62719`) is strictly `3` commits ahead / `0` behind `release/windows-v1.2.0` (`daf0901`).

---

## 2. Change Classification Across Commits (7 Required Categories)

### A. Commit `c8bcf45` (`IPX-01 FIX2` — 78 files) — **CANCELLED**
| Category | Files |
|---|---|
| `IPX_EXPERIMENTAL_UI` | `src/renderer/src/utils/adaptive-geometry.ts` (new), `adaptive-artwork.ts` (new), `adaptive-rotation.ts` (new), `radial-waveform.ts` (new), `use-track-waveform.ts` (new), `src/shared/types/stage5.ts`, `scripts/ipx01/visual-qa.cjs`, `tests/ipx01-immersive-playback-2.0.test.ts` |
| `PROTECTED_UI` *(modified by IPX)* | `src/renderer/src/components/VinylTurntable.tsx` (+891/-), `src/renderer/src/pages/NowPlayingPage.tsx` (+341/-), `src/renderer/src/utils/vinyl-geometry.ts` (+68), `src/renderer/src/components/NveSpectrumCanvas.tsx`, `src/renderer/src/components/Sidebar.tsx`, `src/renderer/src/utils/audio-telemetry.ts`, `circular-progress.ts`, `presentation-lifecycle.ts`, `tests/nve-imp03-04-integration.test.ts`, `tests/phase611-fixes-and-playback.test.ts`, `tests/r19-playback-recovery.test.ts` |
| `DOCUMENTATION` | `.gitignore`, `scripts/iur/release-preflight.mjs`, `scripts/release/v1.1.0-stable-electron-builder.yml`, `.ai-context/*`, `docs/design/*`, `docs/release/*` (~56 doc/meta files) |

### B. Commit `2f2b9dd` (`Native Analyzer Fix` — 8 files)
| Category | Files |
|---|---|
| `NATIVE_AUDIO` | `native/crates/not-audio/src/acra/spectrum.rs`, `native/crates/not-windows/src/analyzer.rs`, `native/crates/not-windows/src/lib.rs`, `src/main/native/analyzer-ipc.ts`, `src/main/native/analyzer-worker.ts`, `tests/not-native-analyzer-audit.test.ts` |
| `DOCUMENTATION` | `.vscode/settings.json`, `NOT_NATIVE_ANALYZER_AUDIT_REPORT.md` |

### C. Commit `d6fd3fb` (`Windows Host v2.0` — 28 files)
| Category | Files |
|---|---|
| `HOST_CORE` | `src/main/services/connect/host-service.ts`, `src/main/services/connect/device-auth-service.ts`, `src/main/services/connect/playback-proposal.ts` (new), `src/main/services/connect/remote-gateway-service.ts`, `src/main/index.ts`, `src/main/utils/user-data-path.ts`, `scripts/cross-platform/*`, `tests/windows-host-v2-cross-platform.test.ts`, `tests/helpers/connect-remote-fixture.ts`, `tests/phase63-remote-security.test.ts` |
| `CONNECT` | `src/main/services/connect/connect-client.ts`, `src/main/services/connect/connect-repository.ts`, `src/shared/types/connect.ts` |
| `DATA` | `src/main/database/migrations.ts` (v14), `src/main/database/backup-safety.ts` |
| `DOCUMENTATION` | `.ai-context/{CHANGELOG,CURRENT_STATE,NEXT_TASK}.md`, `docs/USER_GUIDE.md`, `src/shared/user-guide/guide-content.ts`, `docs/cross-platform/*` |

### D. Uncommitted Working Tree on `feat/windows-host-v2.0-cross-platform` (5 files)
| Category | Files |
|---|---|
| `HOST_CORE` / `CONNECT` | `src/main/services/connect/host-service.ts` (`GET /api/v1/library/tracks/:trackId/waveform`), `src/shared/types/connect.ts` (`trackWaveform: true`), `tests/windows-host-v2-cross-platform.test.ts` |
| `DOCUMENTATION` | `.ai-context/CURRENT_STATE.md`, `.ai-context/NEXT_TASK.md` |

### E. Commits `354b545..1f62719` (`feature/not-v1.2.0-unified-iur` — CI & Native Verification)
| Category | Files |
|---|---|
| `HOST_CORE` / `NATIVE_AUDIO` / `DOCUMENTATION` | `.github/workflows/build-windows.yml`, `.github/workflows/release-windows.yml`, `package.json`, `package-lock.json`, `scripts/verify-electron-sqlite.mjs`, `scripts/iur/sync-version.mjs`, `tests/ci-workflow-consistency.test.ts`, `tests/phase710-brand-glass-rc5.test.ts`, `docs/USER_GUIDE.md` |

---

## 3. Dependency & File-Overlap Analysis

- **Code-File Overlap (`c8bcf45` vs `2f2b9dd` / `d6fd3fb` / Working Tree):** **ZERO (`0` code files overlap)**.
- **Only Overlapping Paths:** `.ai-context/CHANGELOG.md`, `.ai-context/CURRENT_STATE.md`, `.ai-context/NEXT_TASK.md` (documentation/memory files only).
- **Runtime Dependency:** `d6fd3fb` (`Host v2`) and `2f2b9dd` (`Native Analyzer`) have **zero import or symbol dependency** on any `c8bcf45` IPX 2.0 UI file.
- **Direct-Merge Risk (`CONFIRMED` by Codex `01a2b151-70b6-7c20-ab71-7aa056dde55a`):** Merging `feat/windows-host-v2.0-cross-platform` directly into `release/windows-v1.2.0` would fast-forward across `c8bcf45`, reintroducing the cancelled IPX 2.0 UI into Windows Stable and altering protected `VinylTurntable.tsx`, `NowPlayingPage.tsx`, and `vinyl-geometry.ts`. Furthermore, the currently packaged `release/windows-host-v2-uat/win-unpacked/NOT-Host-v2-UAT.exe` (`1.3.0-hostv2.1`) was built from `feat/windows-host-v2.0-cross-platform` and therefore contains `c8bcf45`.

---

## 4. Safe Integration Proposal (For Stage 1+ After PO Approval)

1. **Do NOT merge `feat/windows-host-v2.0-cross-platform` into `release/windows-v1.2.0`.**
2. **Create a clean stabilization branch** from `feature/not-v1.2.0-unified-iur` (`1f62719`) — or `release/windows-v1.2.0` (`daf0901`) + the 3 CI commits.
3. **Cherry-pick cleanly:**
   - `2f2b9dd` (Native Analyzer fix — 0 IPX files)
   - `d6fd3fb` (Windows Host v2.0 — resolve `.ai-context/*` conflicts manually)
   - Remediated waveform endpoint patch (after fixing `STG0-06`: remove hardcoded `D:\ffmpeg` path, add `headersSent` guard, cap `waveform-cache`).
4. **Verify Protected R19 UI Parity:** Run `tests/fix1-protected-parity.test.ts`, `npm run lint`, `npm test`, `npm run test:electron`, and visually confirm R19/v1.2.0 Focus Vinyl & Orbital are 100% preserved before packaging a clean Host v2 candidate.
