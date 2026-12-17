# ECU_03_MOTION_TOKEN_REFERENCE.md — NỐT Motion System Tokens

- **Authoritative TypeScript Source:** `src/shared/contracts/motion-tokens.ts`
- **CSS Custom Properties:** `src/renderer/src/styles/motion-tokens.css` (imported in `src/renderer/src/styles/index.css`)
- **Durations:** `--not-dur-instant: 0ms`, `--not-dur-micro: 100ms`, `--not-dur-fast: 140ms`, `--not-dur-control: 180ms`, `--not-dur-overlay: 210ms`, `--not-dur-page: 260ms`, `--not-dur-modal: 300ms`, `--not-dur-ambient: 480ms`, `--not-dur-story: 600ms`.
- **Easings:** `--not-ease-standard`, `--not-ease-enter`, `--not-ease-exit`, `--not-ease-emphasized`, `--not-ease-spring-snappy`, `--not-ease-linear`.
- **5-Mode Adaptive Precedence (`animation-policy.ts`):**
  1. `osReducedMotion || preferences.reducedMotion || motionMode === 'reduced'` → `'reduced'`
  2. `adpoPressure === 'critical' || !allowNonessentialVisuals` → `'lite'` (overrides explicit `'full'`)
  3. `motionMode === 'lite' || (motionMode === 'auto' && uiQualityPreset === 'power-saver')` → `'lite'`
  4. `motionMode === 'balanced'` → `'balanced'`
  5. `motionMode === 'full'` → `'full'`
  6. `motionMode === 'auto'` → `(onBattery || adpoPressure === 'elevated' || uiQualityPreset === 'balanced') ? 'balanced' : 'full'`.
