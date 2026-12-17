# ECU_MOTION_SPECIFICATION.md — NỐT Motion System & Adaptive Engine

## 1. Audit of Existing Motion Surfaces (v1.1.0)
- **Existing Foundation:** `src/renderer/src/utils/animation-policy.ts` (`resolveUiAnimationPolicy`, `data-app-hidden`, `data-resume-sync`), `src/renderer/src/styles/index.css` (`lp-vinyl-spin`, `lp-ambient-layer`, `.reduced-motion`), `gallery-motion.ts` (GPU-composited 7-card Editorial Gallery).
- **Identified Gaps:**
  1. Ad-hoc inline Tailwind durations (`transition`, `duration-300`, `duration-500`, `duration-700`) scattered across pages/components without centralized tokens.
  2. Missing page enter/exit transitions (route switches in `App.tsx` snap abruptly).
  3. Inconsistent hover/press/focus micro-interactions across buttons, cards, list rows, context menus, dialogs, and toast notifications.
  4. `UiQualityPreset` currently has 3 levels (`high`, `balanced`, `power-saver`) + `reducedMotion` boolean; lacks explicit `Auto` (capability/ADPO-driven) and `Lite` modes.
  5. Cross-platform targets (Android TV D-pad focus, Android Car driving-safe static mode) are not yet modeled in motion tokens.

## 2. Centralized Motion Tokens
Define CSS custom properties in `src/renderer/src/styles/motion-tokens.css` + typed mirror in `src/shared/contracts/motion-tokens.ts`:
- **Durations (Baseline for `Full`):**
  - `--not-dur-micro`: `120ms` (80–160 ms range: icon hover, press, focus ring)
  - `--not-dur-control`: `160ms` (120–200 ms: buttons, toggles, sliders)
  - `--not-dur-overlay`: `180ms` (150–220 ms: dropdowns, context menus, tooltips)
  - `--not-dur-page`: `240ms` (200–300 ms: page transitions, sidebar drawer)
  - `--not-dur-modal`: `280ms` (250–350 ms: dialogs, Mini Player morph)
  - `--not-dur-ambient`: `480ms` (300–600 ms: artwork crossfades, background diffusion)
  - `--not-dur-story`: `600ms` (400–800 ms: Recap storytelling)
- **Easing Curves:**
  - `--not-ease-standard`: `cubic-bezier(0.22, 1, 0.36, 1)` (editorial deceleration)
  - `--not-ease-exit`: `cubic-bezier(0.4, 0, 1, 1)`
  - `--not-ease-spring-snappy`: `cubic-bezier(0.16, 1, 0.3, 1)`
- **GPU-Only Rule:** Animate only `transform` and `opacity` (plus `background-color`/`border-color` on static surfaces). Ban `width`/`height`/`top`/`left` layout animations and animated `backdrop-filter` blur radius changes.

## 3. Adaptive Motion Engine (5 Modes)
Extend `resolveUiAnimationPolicy` (backward-compatible with `uiQualityPreset`):
1. **`auto`** (Default): Selects `full` on AC/normal pressure, `balanced` on battery/elevated pressure, `lite` on critical ADPO pressure or low-capability iGPU, `reduced` if OS `prefers-reduced-motion` is true.
2. **`full`**: All duration tokens at 1.0x, ambient crossfades & vinyl spin enabled.
3. **`balanced`**: Durations scaled 0.75x, ambient crossfades simplified, background diffusion capped.
4. **`lite`**: Durations scaled 0.5x (`<= 150ms`), disables ambient blur/diffusion & decorative hover lifts; keeps functional state feedback.
5. **`reduced`**: `0ms` decorative transitions, `vinylSpinAllowed = false`, instant state snaps, `120ms` max opacity-only fades for orientation.
- **Hidden/Minimized Suspension:** `data-app-hidden="true"` immediately pauses `lp-vinyl-rotor`, ambient layers, and WAAPI animations.

## 4. Protected Visual Surfaces
- **Focus Vinyl (`ADR-057`):** Preserve `lp-vinyl-spin` (33 1/3 RPM = `1.8s`), tonearm geometry, radial arc lyrics, opacity gradient, and layering. Only polish enter/exit transitions around the container without altering resting geometry.
- **Editorial Playlist Gallery:** Preserve `gallery-motion.ts` 7-card transforms and giant typography.
