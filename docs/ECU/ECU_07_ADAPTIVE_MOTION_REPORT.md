# ECU-07 — Adaptive Motion Engine Report

- **Phase:** `ECU-07` (Adaptive Motion Engine)
- **Status:** `TECHNICALLY_COMPLETE_AWAITING_UAT_02`
- **Verification:** `npm run lint` PASS; `tests/ecu07-adaptive-motion.test.ts` (4/4 PASS).

## Summary of Changes

1. **Policy Precedence & Hysteresis Stability ([animation-policy.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/utils/animation-policy.ts)):**
   - Added `stepAutoMotionHysteresis` with `AUTO_MOTION_UPGRADE_COOLDOWN_MS = 5000`:
     - Downgrades (e.g., `full -> balanced -> lite`) apply **immediately** to protect audio playback.
     - Upgrades wait 5,000 ms of sustained normal pressure before stepping back up, preventing rapid oscillation.
   - Added `adaptationReason` (`'user-reduced' | 'os-reduced' | 'adpo-critical' | 'power-saver' | 'battery-or-elevated' | 'explicit' | 'auto-full'`).
2. **Selected vs Effective Motion Mode UI ([ProfilePage.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/pages/ProfilePage.tsx)):**
   - Added `data-testid="motion-mode-effective-badge"` showing `Đang áp dụng: <effectiveMotionMode>` along with `(Tự động)`, `(Bảo vệ âm thanh ADPO)`, or `(Theo cài đặt OS)` when adapted.
3. **Lifecycle Cleanup, Visibility & Cross-Platform Reuse:**
   - `QueueDrawer.tsx`, `use-preloaded-artwork.ts`, `App.tsx` background preloader, and `animation-policy.ts` snap-rAF all cancel pending timers/rAFs and release stale image references on unmount or rapid state changes.
   - `src/shared/contracts/motion-tokens.ts` and `src/shared/contracts/listening-history.ts` remain platform-agnostic for future Android / iOS / TV / Auto integration.
4. **Large Library Scaling (`tests/ecu07-adaptive-motion.test.ts`):**
   - Verified 100 / 1,000 / 10,000-track normalized Vietnamese search completes well under 250 ms (`31.58 ms` total across all 3 scales).
