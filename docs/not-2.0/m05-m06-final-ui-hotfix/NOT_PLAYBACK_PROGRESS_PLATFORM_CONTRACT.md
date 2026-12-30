# NỐT 2.0 — Playback Progress Platform Contract Verification (Section 3)

## 1. Mandatory Product Owner Contract

| Playback Surface | Windows Target | Windows Actual (`NowPlayingPage.tsx` / `MiniPlayer.tsx`) | Android Target | Android Actual (`MobileFocusVinylView.tsx` / `NowPlayingPage.tsx` / `MiniPlayer.tsx`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **MiniBar / MiniPlayer** | Static waveform seekbar | `HybridWaveformSeekBar` (`h-[88px]` 3-region MiniBar) | Static waveform seekbar | `HybridWaveformSeekBar` (`h-6` compact wrapper) | **PASS** |
| **Standard Now Playing** | Original progress bar | Original `lp-slider` linear range input (`LiveNowPlayingProgressBar`) | Static waveform seekbar | `HybridWaveformSeekBar` (high-density two-tier static waveform) | **PASS** |
| **Focus Vinyl** | Original progress bar | Original `lp-slider` linear progress bar (`LiveNowPlayingProgressBar`) | Original progress bar | Original smooth curved SVG `<path>` arc (`data-has-waveform="false"`) | **PASS** |
| **Orbital** | Original progress bar | Original `lp-slider` linear progress bar (`LiveNowPlayingProgressBar`) | Original progress bar | Original linear progress bar (`useWaveformSeek={false}`) | **PASS** |

## 2. Automated Contract Enforcement
- **Windows:** [`tests/final-ui-hotfix-contract.test.ts`](file:///g:/Source%20code%20DoReMi/tests/final-ui-hotfix-contract.test.ts) (`30/30 PASS`) and [`tests/m05-m06-design-and-theme.test.ts`](file:///g:/Source%20code%20DoReMi/tests/m05-m06-design-and-theme.test.ts) assert that `NowPlayingPage.tsx` uses `lp-slider` (not `HybridWaveformSeekBar`) across Standard/Focus/Orbital while `MiniPlayer.tsx` uses `HybridWaveformSeekBar`.
- **Android:** [`tests/android-final-ui-hotfix.test.ts`](file:///G:/NOT-Android-Phone/tests/android-final-ui-hotfix.test.ts) (`5/5 PASS`) asserts `MobileFocusVinylView.tsx` renders `data-has-waveform="false"`, `NowPlayingPage.tsx` uses static waveform on Standard and `useWaveformSeek={false}` on Orbital, and `MiniPlayer.tsx` uses `HybridWaveformSeekBar`.
- **Visual Verification:** Confirmed in Windows Round 3A + `03-minibar-library-dark-1280x720.png` and Android Rounds 3C–3F (`01`, `02`, `03`, `04`, `09`).
