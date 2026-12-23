# NỐT — UXR IMPLEMENTATION REPORT

## A. Executive Summary
- **Current Stage:** Stage 4 Complete — Packaged Stable Candidate Ready (`UXR-01` → `UXR-16`).
- **Completed Tasks:** `UXR-01` through `UXR-16`.
- **Resolved Defects:** `UX-01` (Vietnamese Unicode), `UX-02` (Unified Library), `UX-03` (Remote Journey), `UX-04` (Connection UI Progressive Disclosure), `UX-05` (Experience Consistency), `UX-06` (Remote HTTPS 1–3s Playback Interruption).
- **Remaining Blockers:** Physical Cross-Device Packaged UAT (`UXR_FINAL_READY_FOR_PACKAGED_UAT`) + `phase667-fix4-transition-and-warmup.test.ts` (`BLOCKED_ENV` without `DOREMI_REAL_FFMPEG_DIR`).

## B. Product Owner Issue Mapping
| Issue | Priority | Root Cause | Status | Evidence |
|---|---|---|---|---|
| UX-01 Unicode | P1 | Corrupted literal `M? th? vi?n m?y ch?` in `ServerPage.tsx:1817` | Resolved | `ServerPage.tsx`, `uxr-stage1-remote-buffering-and-unicode.test.ts` |
| UX-02 Unified Library | P0 | `LibrarySourceId` lacked `'all'`; `UiStore` only read local tracks; `LibraryPage` branched to `RemoteLibraryBrowser` | Resolved | `library-source.ts`, `connect-store-core.ts`, `ui-store.ts`, `LibraryPage.tsx`, `uxr-stage2-unified-library.test.ts` |
| UX-03 User Journey | P1 | Required opening separate Remote Library after connecting | Resolved | `ServerPage.tsx` primary CTA `"Nghe nhạc trong Thư viện"` + auto-sync |
| UX-04 Connection UI | P2 | Technical controls exposed at primary card level | Resolved | `ServerPage.tsx` collapsible `"Nâng cao"` section |
| UX-05 Experience Consistency | P1 | Search, Albums, Artists, Home, Playlists, Favorites isolated from Remote | Resolved | `SearchPage.tsx`, `ArtistDetailPage.tsx`, `HomePage.tsx`, `playlist-repository.ts` |
| UX-06 Remote Playback | P0 | Zero read-ahead for open-ended `Range: bytes=0-` + TCP backpressure pause over Tailscale Funnel + single-attempt recovery limit | Resolved | `remote-playback-buffer.ts`, `connect-client.ts`, `uxr-stage1-remote-buffering-and-unicode.test.ts`, `phase63-remote-playback-e2e.test.ts` |

## C. UXR Progress
| Task | Status | Evidence |
|---|---|---|
| UXR-01 | Done | Architecture & User Journey audit completed |
| UXR-02 | Done | `ServerPage.tsx` fixed, `src/` audited |
| UXR-03 | Done | Remote HTTPS pipeline audited end-to-end |
| UXR-04 | Done | `RemotePlaybackBuffer.computeAdaptiveBufferTargetBytes` (`1.5–4 MiB`) + bounded read-ahead queue |
| UXR-05 | Done | Multi-attempt recovery (`5` consecutive / `20` total) + exponential backoff + transient error retries |
| UXR-06 | Done | `LibrarySourceId` (`'all'`), `unifiedLibrarySources`, SQLite v10 preserved |
| UXR-07 | Done | `ConnectStore.syncUnifiedCatalog` (`limit=200`, host-deduped, offline-safe) |
| UXR-08 | Done | `UiStore.ensureDerivedLibraryCaches`, `LibraryPage`, `SearchPage`, `ArtistDetailPage` |
| UXR-09 | Done | `PlaylistRepository` mixed Local + Remote playlists & favorites via `app_preferences` |
| UXR-10 | Done | `ServerPage.tsx` progressive disclosure (`Nâng cao` collapsed by default) |
| UXR-11 | Done | Non-blocking async sync & offline availability preservation |
| UXR-12 | Done | `HomePage.tsx` unified discovery (`unifiedLibrarySources` + `unifiedRemoteTracks`) |
| UXR-13 | Done | Subtle sync indicator in `LibraryPage`, `CustomSelect` theme/accent verified |
| UXR-14 | Done | Zero redundant `loadRemoteLibrary` fetches (`phase613` PASS), bounded RAM buffers |
| UXR-15 | Done | Audio Fidelity Audit `4/4 PASS`, Node `375/0/7`, Electron `374/1(flaky-timing)->8/8 PASS` |
| UXR-16 | Done | Packaged `release/v1.1.0-not-uxr-stable-candidate/` + `SHA256SUMS.txt` + smoke `exit 0` |

## D. Remote Playback Diagnostics
- **Actual Engine:** `HTMLAudioElement` (`audio-engine.ts:1388` excludes remote tracks from Rust Native Core) → `lossless-media://remote-track/<hostId>/<trackId>` → `ConnectClientService.resolveRemoteTrackMediaResponse`.
- **Confirmed Bottleneck:** `RemotePlaybackBuffer` only cached `<= 256 KiB` blocks, `createUpstreamWebStream` paused upstream on `desiredSize <= 0`, and allowed only `1` recovery attempt.
- **Fix:** Adaptive `1.5–4 MiB` read-ahead queue (`lowWatermark = 50%`), `5` consecutive / `20` total recoveries with backoff+jitter for both direct proxy and normalized FLAC, and transient network retries in `openPinnedUpstreamWithRetry`.
- **Remaining Limitations:** Physical 30–60 min soak test over live Tailscale Funnel pending Product Owner UAT.

## E. Files Changed
- `src/main/services/connect/remote-playback-buffer.ts`
- `src/main/services/connect/connect-client.ts`
- `src/main/database/playlist-repository.ts`
- `src/shared/contracts/library-source.ts`
- `src/renderer/src/data/prototype-catalog.ts`
- `src/renderer/src/components/LibrarySourcePicker.tsx`
- `src/renderer/src/utils/use-library-browse.ts`
- `src/renderer/src/stores/connect-store-core.ts`
- `src/renderer/src/stores/connect-store.ts`
- `src/renderer/src/stores/ui-store.ts`
- `src/renderer/src/pages/ServerPage.tsx`
- `src/renderer/src/pages/LibraryPage.tsx`
- `src/renderer/src/pages/SearchPage.tsx`
- `src/renderer/src/pages/ArtistDetailPage.tsx`
- `src/renderer/src/pages/HomePage.tsx`
- `tests/uxr-stage1-remote-buffering-and-unicode.test.ts`
- `tests/uxr-stage2-unified-library.test.ts`

## F. Automated Tests (After Final Edit)
- `npm run lint`: **PASS**
- `npm run build` & `electron-vite.nrc04.config.ts`: **PASS**
- `npm run codecs:verify`: **PASS**
- `npm run docs:sync -- --check`: **PASS**
- `npm run smoke:electron`: **PASS** (`exit 0`)
- Packaged `NOT.exe` smoke (`DOREMI_SMOKE_TEST=1`): **PASS** (`exit 0`)
- Full Node Suite (103 non-FFmpeg files): **375 PASS / 0 FAIL / 7 SKIP** (`phase667-fix4-transition-and-warmup.test.ts` `BLOCKED_ENV` missing `ffmpeg.exe`)
- Full Electron Suite (103 non-FFmpeg files): **374 PASS / 1 FAIL** (CPU timing flake in `phase2-playback-queue.test.ts` under 4-way concurrency; standalone Electron re-run **8/8 PASS**)

## G. Packaged Artifacts (`release/v1.1.0-not-uxr-stable-candidate/`)
- `NOT-1.1.0-x64-setup.exe` (`sha256: cd31168829ae65148b918df5a637532298401691f19cddc32d2560b8ad0e4b22`)
- `NOT-1.1.0-x64-portable.exe` (`sha256: 90c5dd764571f34707a8c54e0eaa744ee3463603f34bb52b782dd6584aeebb2a`)
- `NOT-1.1.0-x64-portable.zip` (`sha256: 8c413127108e2848bc6baaaff0633c324010264f15d2126a42010175d04310e4`)
- `win-unpacked/NOT.exe` (`sha256: b45d304f5c964b2f8db915bd0eff4d8fb4a68d9a517dc93807345feeb4b76814`)

## H. Final Verdict
`UXR_FINAL_READY_FOR_PACKAGED_UAT`
