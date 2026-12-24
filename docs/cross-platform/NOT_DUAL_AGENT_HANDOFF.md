# NỐT Dual-Agent Handoff (`CODEX` ↔ `ANTIGRAVITY`)

- **Windows Host & Native Core Owner:** Codex (`G:\Source code DoReMi`)
- **Android Client & Adaptive UI Owner:** Antigravity (`G:\NOT-Android-Phone`)
- **Contract Reference:** [NOT_CROSS_PLATFORM_INTEGRATION_CONTRACT.md](./NOT_CROSS_PLATFORM_INTEGRATION_CONTRACT.md) (`v2.0`)

## File Ownership
- **Codex (`G:\Source code DoReMi`):** `src/main/services/connect/*`, `src/shared/contracts/connect-*.ts`, Windows Host shuffle/recommendation endpoints, Device Registry deduplication by `clientInstallationId`, Windows regression tests.
- **Antigravity (`G:\NOT-Android-Phone`):** `android/app/src/main/java/com/losslessplayer/android/*`, `src/renderer/src/utils/android-*.ts`, `src/renderer/src/utils/mobile-vinyl-geo.ts`, `src/renderer/src/utils/focus-radial-layout.ts`, `src/renderer/src/components/Mobile*.tsx`, `src/renderer/src/components/VinylTurntable.tsx`, `src/renderer/src/components/NveSpectrumCanvas.tsx`, `src/renderer/src/pages/NowPlayingPage.tsx`, `src/renderer/src/stores/player-store.ts`, `src/renderer/src/stores/ui-store.ts`, `tests/android-rc13-integration.test.ts`.

## Handoff Verification
1. Antigravity verifies Android RC13 against both `apiVersion: 1` (`v1.2.0` fallback) and `apiVersion: 2` (`v2.0` Host Shuffle, Host Recommendation, `clientInstallationId`, Remote failover) using a real TLS packaged E2E suite on `NOT_Phone_QA`.
2. Codex implements the corresponding `v2.0` Host endpoints in `G:\Source code DoReMi` against the frozen schemas in `NOT_CROSS_PLATFORM_INTEGRATION_CONTRACT.md`.
