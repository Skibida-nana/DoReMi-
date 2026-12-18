# NER_VISUAL_QA.md & NER_PERFORMANCE_REPORT.md — UAT-R18

## 1. Live Electron Runtime Telemetry (`scripts/unified/ner-r18-runtime-qa.cjs`)
- **Fixture**: 60-second synthetic multi-frequency dynamic WAV (`NER-R18-Dynamic-Test.wav`) in isolated `APPDATA` profile.
- **Floating Player (`HybridWaveformSeekBar`)**:
  - Canvas `285×22` (`dpr=1`), 10 sequential samples over ~3.2s: `alphaSum` varied continuously (`50369 → 52176 → 52751 → 53818 → 56281 → 57379 → 53823 → 54444 → 55373 → 65512`), `nonZero` varied (`902 → 906 → 870 → 892`).
- **Desktop Mini Player (`DesktopMiniPlayerApp`)**:
  - 10 sequential samples while `isPlaying=true`, `barsLen=72`, `liveBandsCount=16`:
  - `liveEnergy`: `0.0375 → 0.0163 → 0.0328 → 0.0196 → 0.0303 → 0.0181 → 0.0289 → 0.0194 → 0.0267 → 0.0176`.
  - `alphaSum`: `56978 → 56593 → 58084 → 53726 → 58062 → 52175 → 53405 → 53857 → 62667 → 60365` (genuine bidirectional audio-reactive movement).

## 2. Visual Screenshots (`qa/logs/ner-r18-visual/`)
- Captured 10 PNGs (`01-home-dark.png` through `10-light-mode-audio-lab.png`).
- Inspected `02-floating-player-playing.png`, `03-desktop-mini-player.png`, `05-settings-playback-transition.png`, `06-audio-lab-toolbar.png`, `07-connect-onboarding.png`: confirmed unified `SegmentedControl` for `0.5s–3s` and `Audio Lab`, wider Floating Player waveform, 72-bar Desktop Mini Player waveform, and clean NỐT Connect hero.

## 3. Startup Performance Comparison
- **R15**: Smoke `1310 ms`, Interactive `822 ms`
- **R16**: Smoke `1366 ms`, Interactive `818 ms`
- **R17**: Smoke `1043 ms`, Interactive `580 ms`
- **R18**: Smoke `1046 ms` (`exit=0`)
