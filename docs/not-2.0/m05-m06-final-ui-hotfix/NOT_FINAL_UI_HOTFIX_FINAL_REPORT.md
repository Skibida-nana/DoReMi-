# NỐT 2.0 — M05–M06 Final Cross-Platform UI/UX & Audio Visualization Hotfix Final Report

- **Date:** 2026-12-29
- **Execution Authority:** Antigravity Only (Zero Codex / Codex CLI)
- **Status:** `TECHNICAL_PASS_OWNER_PHYSICAL_UAT_REQUIRED` (Hold before M07)

## 1. Source Control Baseline (Uncommitted — No Auto-Commit/Push/Merge)
- **Windows (`g:\Source code DoReMi`):** Branch `feature/not-2.0-m05-m06-integrated`, Base SHA `b23f87d3fbe9935767ad049ab240243454542a4b` (`release/v1.2.0/` untouched).
- **Android (`G:\NOT-Android-Phone`):** Branch `feature/not-android-ui-ux-refinement`, Base SHA `a7fa2442fb5f5608b11902ee162fb16b0caa0f84`.

## 2. Packaged Artifacts & SHA-256 (`G:\Source code DoReMi\qa\packaged\not-2.0-m05-m06-final-ui-hotfix\`)
| Artifact | Size (Bytes) | SHA-256 |
| :--- | ---: | :--- |
| `windows\NOT-2.0.0-m05.ecosystem-final-ui-hotfix-setup.exe` | `8,533,568` | `d0de1008aab4856aaf32698ea83ea76fac1bd31e9cafcc17039b9aa0ca4f1cbb` |
| `windows\NOT-2.0.0-m05.ecosystem-final-ui-hotfix-portable.exe` | `23,805,440` | `44f1fc6e6be92485e046fafe2975bebfca1c8354eca3080d9079f0ce0267e6ff` |
| `windows\NOT-2.0.0-m05.ecosystem-final-ui-hotfix-portable.zip` | `8,724,390` | `e4c6194179b66dd83afb938dff6bcb846ccc87104c14124ac2271db7244bafcb` |
| `windows\unpacked\not-2-m05-m06-final-ui-hotfix.exe` | `23,805,440` | `44f1fc6e6be92485e046fafe2975bebfca1c8354eca3080d9079f0ce0267e6ff` |
| `android\not-android-final-ui-hotfix-debug.apk` | `10,687,220` | `88951f56e045bb69942c4128cab7d5e47f16ac8ae44a4b29114d72dfdc7fb485` |

## 3. Summary of Completed Hotfixes
- **Section 3 Contract:** Enforced exact platform × mode progress bar vs static waveform mapping on Windows & Android.
- **HOTFIX-01:** Eliminated 250 ms `Date.now()` cache-key churn and single-canvas full redraws via deterministic keys + two-layer offscreen static canvas cache.
- **HOTFIX-02:** Redesigned Windows MiniBar (`h-[88px]`) into 3 balanced functional regions with full-width static waveform & responsive overflow.
- **HOTFIX-03 / 04:** Tightened Windows & Android FFT dynamic window (`[-54..-4 dBFS]` + `+5.5 dB` HF tilt, 64 log bands on Android), crest-preserving `pow(1.38)` curve, `z-[15]`, and 2-fold bottom-arc Focus Vinyl spectrum mapping.
- **HOTFIX-05 / 06:** Decoupled `AudioLabSpectrumCanvas` (`memo`) from SVG Bode plot and placed EQ controls directly below the graph on Windows.
- **HOTFIX-07 / 08:** Mobile-native Android Audio Lab, real `AudioTrack` / `NotDspAudioProcessor` Signal Path (removed `Windows Shared Mixer`), and `eqMode` wired in `updateDspConfig`.
- **HOTFIX-09 / 10:** Centered Android Album Detail hero with multi-format badge & cover palette, centralized `--not-bottom-inset` (`197px` runtime verified), and synced Light Mode system status bar icon contrast.

## 4. Open / `NOT_RUN` Items
- **Gate I Physical Device UAT (Honor X9e Pro):** `NOT_RUN` (`OWNER PHYSICAL UAT REQUIRED`).
- **Windows High-Res / Scaled DPIs (`2560×1440`, Ultrawide, `125%–200%`):** `NOT_RUN`.
- **Multi-Device Physical LAN Integration:** `NOT_RUN` in this hotfix sprint (emulator offline + Windows standalone verified).
