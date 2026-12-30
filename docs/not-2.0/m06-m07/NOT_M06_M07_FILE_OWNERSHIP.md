# NỐT 2.0 — M06 & M07 File Ownership Matrix (Single-Writer Lock)

Nguyên tắc: **Không để Antigravity và Codex sửa đồng thời cùng một file.** Nếu một file cần cả hai bên liên quan, chỉ có **Sole Writer** được phép sửa; bên còn lại gửi yêu cầu qua `NOT_M06_M07_AGENT_HANDOFF.md`.

## 1. Protected Files (ZERO EDITS)
- `G:\Source code DoReMi\release\v1.2.0\**` (Stable Reference)
- `G:\Source code DoReMi\qa\packaged\not-2.0-playback-lyrics-gesture-hotfix\**` (Prior QA Build)
- `G:\Source code DoReMi\src\renderer\src\components\MiniPlayer.tsx` (Windows MiniBar v1.2.0 Restore)
- `G:\Source code DoReMi\src\renderer\src\components\HybridWaveformSeekBar.tsx` (Windows MiniBar Waveform)
- `G:\Source code DoReMi\src\renderer\src\utils\waveform-seek.ts` (Windows MiniBar Seek)

## 2. Codex Sole Ownership
| Module / File | Phạm vi nhiệm vụ |
|---|---|
| `src/shared/utils/lyrics-parser.ts` (Win & Android) | UX-01 Enhanced LRC, `v1:`/`bg:` prefix, syllable join, normalized contract |
| `android/.../AndroidLyricsExtractor.kt` | UX-01 audit & safe raw extraction |
| `android/.../AndroidPlaybackCoordinator.kt` | UX-03/04 monotonic `stateSeq`, `trackGeneration`, `seekEpoch`, single authority |
| `android/.../MainActivity.kt` | UX-03/04 bridge audit, M07 feature-gated bridge handlers |
| `android/.../BridgeContract.kt` | M07 feature gates + Moments/Identity bridge contracts |
| `android/.../NotLibraryDatabase.kt` & `NotConnectClient.kt` | M07-A/B SQLite `DB_VERSION = 3` (`track_moments`, `content_sha256`), Host sync |
| `G:\NOT-Android-Phone\src\renderer\src\stores\player-store.ts` | UX-04 monotonic guard, M07-B `SourceResolver` playback integration |
| `G:\NOT-Android-Phone\src\renderer\src\utils\android-diagnostics.ts` | UX-03/04 bounded touch/bridge/long-task ring buffer |
| `src/renderer/src/utils/dynamic-color.ts` (Win & Android) | UX-10 monochrome detection & color fidelity |
| `src/renderer/src/utils/adaptive-artwork.ts` (Win & Android) | UX-10 pixel extraction, neutral fallback, generation guard |
| `G:\Source code DoReMi\src\renderer\src\utils\audio-telemetry.ts` | UX-11 `ContinuousSpectrumStateStore` |
| `G:\Source code DoReMi\src\renderer\src\components\NveSpectrumCanvas.tsx` | UX-11 zero-flash seed & continuous buffer on mode switch |
| `src/shared/contracts/feature-gates.ts` (Win & Android) | `moments_mvp`, `adaptive_library_mvp` runtime gates |
| `src/shared/utils/adaptive-source-resolver.ts` (Win & Android) | M07-B deterministic `SourceResolver` |
| `native/crates/not-storage/src/migrations.rs` & `repositories.rs` | M07-A/B SQLite `v16` (`track_moments`, lazy hash cache) |
| `native/crates/not-connect/src/server.rs` | UX-10 CORS header verify; M07-A `/api/v1/moments*` gated API |
| `tauri-m04/src-tauri/src/**` | M07-A/B feature-gated Tauri commands |
| `tests/lyrics-normalization-ux01.test.ts`, `tests/android-playback-authority-ux04.test.ts`, `tests/adaptive-artwork-theme-ux10.test.ts`, `tests/windows-visualizer-continuity-ux11.test.ts`, `tests/m07-*.test.ts` | Automated regression & negative gate tests |

## 3. Antigravity Sole Ownership
| Module / File | Phạm vi nhiệm vụ |
|---|---|
| `G:\NOT-Android-Phone\src\renderer\src\app\App.tsx` | UX-06/07 persistent background route + `NowPlayingPage` overlay |
| `G:\NOT-Android-Phone\src\renderer\src\stores\ui-store.ts` | UX-07 bounded `NavigationStateCache`, M07 UAT experimental toggle state |
| `G:\NOT-Android-Phone\src\renderer\src\utils\mobile-vinyl-geo.ts` | UX-02 Focus Vinyl/Orbital non-overlap geometry |
| `G:\NOT-Android-Phone\src\renderer\src\components\MobileFocusVinylView.tsx` | UX-02 Focus Vinyl lyrics bounds + UX-10 adaptive color wiring |
| `G:\NOT-Android-Phone\src\renderer\src\components\OrbitalMinimalLyrics.tsx` | UX-02 Orbital bounded lyrics |
| `src/renderer/src/components/NowPlayingLyricsPanel.tsx` & `utils/lyrics-autoscroll.ts` (Android + Win regression check) | UX-01/02 clean text render + smooth bounded auto-follow |
| `G:\NOT-Android-Phone\src\renderer\src\utils\now-playing-gesture.ts` | UX-03/05/06/08 unified gesture arbitration |
| `G:\NOT-Android-Phone\src\renderer\src\components\OverlayLayer.tsx` & `QueueDrawer.tsx` | UX-03 cleanup backdrop/scroll-lock/pointer-capture |
| `G:\NOT-Android-Phone\src\renderer\src\pages\AudioLabPage.tsx` & EQ panels (`FrequencyResponseGraph.tsx`, `GraphicEqPanel.tsx`, `ParametricEqPanel.tsx`, `AudioLabPresetManager.tsx`) | UX-09 mobile-first >=48dp touch redesign |
| `G:\NOT-Android-Phone\src\renderer\src\pages\NowPlayingPage.tsx` | UX-05/06/08/10 Android shell transitions + M07-A Moments markers/action |
| `G:\Source code DoReMi\src\renderer\src\pages\NowPlayingPage.tsx` | Handoff-coordinated: UX-11 `NveSpectrumCanvas` continuity props + M07-A gated Moments UI |
| `src/renderer/src/components/MomentsSheet.tsx` (Win & Android) & Library adaptive badges | M07-A/B feature-gated UI |
| `docs/not-2.0/m06-m07/**`, `.ai-context/**`, `qa/packaged/not-2.0-m06-final-m07-mvp/**` | Deliverables, memory, packaging |
