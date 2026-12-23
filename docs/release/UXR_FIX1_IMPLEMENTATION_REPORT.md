# NỐT — UXR-FIX1 IMPLEMENTATION REPORT

## A. Executive Summary
- **Current Checkpoint:** `UXR_FIX1_PRODUCT_OWNER_UAT_PASS` (50/50 PASS) → `UXR_FIX1_FINAL_PACKAGED_UAT_READY`
- **Completed Groups:** Group A (Unified Playback Resolution), Group B (Startup & Connection Optimization), Group C (Client Independent Library), Group D (Intelligent Track Transition), Group E (Integrated Targeted Regression & `win-unpacked` UAT Build).
- **Product Owner Integrated UAT (`qa/packaged/uxr-fix1-integrated-uat/win-unpacked/NOT.exe`, SHA-256 `AC81AAC99641AC9E399578589A5B9084C2905A822B7B49817BA8BA79184CDE58`):** **50 PASS / 0 FAIL / 0 N/A / 0 NOT_RUN** (Group A: 10/10, Group B: 6/6, Group C: 12/12, Group D: 13/13, Group E: 9/9).
- **User-Observed Performance Estimates:** Startup connection 2–3s (down from 5–6s), First Remote playback 3–4s, Next Remote 1–2s, Previous Remote ~1s, 30-min continuous Remote playback without interruption.
- **Deferred Performance Backlog:** `PERF-01`..`PERF-07` (`PHYSICAL_PERFORMANCE_BENCHMARK_DEFERRED`).
- **Remaining Blockers:** Final 25-item Packaged Physical UAT (`release/v1.1.0-not-uxr-fix1-stable-candidate/`).
- **Release Readiness:** `UXR_FIX1_FINAL_PACKAGED_UAT_READY`.

## B. Product Owner Issue Mapping
| Issue | Root Cause / Decision | Status | Evidence |
|---|---|---|---|
| UXR-BUG-07 Direct Playback | `LibraryPage`, `SearchPage`, `AlbumDetailPage`, `PlaylistDetailPage`, `StatisticsPage`, `uiStore.playQuickPick` (`'all'`) bypassed `externalTrackResolver` via `libraryStore.getTrackById(...)`; `audio-engine` Auto Continue blocked `'all'` scope | Resolved | `ui-store.ts:playTrack`, `audio-engine.ts`, `tests/uxr-fix1-unified-playback.test.ts` |
| UXR-BUG-08 Startup Latency | In-memory-only `unifiedHostTracks` + sequential LAN probe (`10s` timeout) + `1.2s` mDNS before Remote HTTPS probe | Optimized (Code) · `PHYSICAL_BENCHMARK_REQUIRED` | `catalog-cache.ts`, `smart-connection-manager.ts`, `connect-client.ts`, `connect-store-core.ts`, `tests/uxr-fix1-startup-and-cache.test.ts` |
| UXR-FEAT-01 Client Exclusion | Client-only exclusion persisted in SQLite `app_preferences` (`uxr.client_remote_exclusions.v1`) using stable `remote::<hostId>::<trackId>` | Implemented | `playlist-repository.ts`, `connect-store-core.ts`, `ui-store.ts`, `LibraryTrackMenu.tsx`, `ServerPage.tsx`, `tests/uxr-fix1-client-exclusion.test.ts` |
| UXR-FEAT-02 Intelligent Transition | Extended Phase 6.6.7 warmup with queue-aware `predictNextPlayableTrackId`, bounded LRU Dual-Buffer & Smart Previous Cache preservation | Implemented | `next-track-predictor.ts`, `connect-store.ts`, `connect-client.ts`, `tests/uxr-fix1-intelligent-transition.test.ts`, `tests/phase667-fix4-transition-and-warmup.test.ts` |

## C. Playback Entry Point Results
| Entry Point | Before | After | Evidence |
|---|---|---|---|
| Library Direct Play | FAIL (Remote) | PASS (Unified `playTrack`) | `LibraryPage.tsx`, `ui-store.ts`, `tests/uxr-fix1-unified-playback.test.ts` |
| Menu Play | FAIL (Remote) | PASS (Unified `playTrack`) | `LibraryPage.tsx`, `SearchPage.tsx`, `AlbumDetailPage.tsx` |
| Play Next | PASS | PASS (Preserved LIFO) | `tests/uxr-fix1-unified-playback.test.ts` |
| Folder Playback | PASS | PASS | `LibraryFoldersTab.tsx` |
| Search | FAIL (Remote) | PASS (Unified `playTrack`) | `SearchPage.tsx` |
| Albums | FAIL (Track click) | PASS (Unified `playTrack` + source scope) | `AlbumDetailPage.tsx`, `ui-store.ts:playAlbum` |
| Artists | PASS | PASS (Unified `playTrack`) | `ArtistDetailPage.tsx` |
| Playlist | FAIL (Track click) | PASS (Unified `playTrack`) | `PlaylistDetailPage.tsx` |
| Favorites | FAIL (Remote) | PASS (Unified `playTrack`) | `LibraryPage.tsx` |
| Home Discovery | FAIL (`'all'` scope) | PASS (`playQuickPick` + `activeSessionTrack`) | `HomePage.tsx`, `ui-store.ts` |

## D. Startup & Connection Optimization
- **Persistent Catalog Cache (`ConnectCatalogCache`)**: Metadata-only per-host JSON cache (`userData/connect-catalog-cache/<hostId>.json`, schema v1, no tokens/URLs/audio) loads during `ConnectStore.refreshSnapshots()` so Remote tracks render immediately while Host reconnects (marked `missing` until connected), and skips redundant pagination when `summary.updatedAt` matches.
- **Parallel Remote Reconnect & Fast LAN Probe**: `SmartConnectionManager` launches `prepareRemoteTransport` in parallel with `prepareLanTransport` when `mode === 'automatic'` and `preferredTransport === 'remote-https'` (preserving LAN priority when LAN succeeds), `LAN_PROBE_TIMEOUT_MS` reduced from `10,000 ms` to `2,500 ms`, mDNS scan reduced from `1,200 ms` to `800 ms`.
- **Live Startup Metrics**: `PHYSICAL_BENCHMARK_REQUIRED` on real Host/Client network.

## E. Client Exclusion
- **Identity**: `remote::<hostId>::<remoteTrackId>` (independent of IP, transport `lan-direct`/`remote-https`, temporary URLs, and tokens).
- **Storage**: `app_preferences` (`uxr.client_remote_exclusions.v1`) in SQLite `v10` (zero schema migration, zero Host mutation, zero source file deletion).
- **Visibility & Queue**: Filtered centrally in `ConnectStore.rebuildUnifiedRemoteTracks`, `isRemoteTrackPlayable`, `resolveAutoContinue`, `RemoteLibraryBrowser`, and `uiStore.isTrackIdPlayable`. Manual playlist references are preserved non-destructively for restore. Active queue removes future entries while letting the currently playing track finish.
- **UI**: `"Loại bỏ khỏi thư viện của tôi"` in `LibraryTrackMenu.tsx` and `"Bài hát đã loại bỏ"` restore panel in `ServerPage.tsx`.

## F. Intelligent Track Transition
- **Reused Phase 6.6.7**: Preserved `ConnectClientService` `warmTrack`, `remoteAlac.warmup`, `resolveRemoteFlacPlan`, `RemotePlaybackBuffer` (`4 MiB` / `128`-entry LRU + `HEAD` validation), and foreground priority preemption (`tests/phase667-fix4-transition-and-warmup.test.ts` **9/9 PASS** with FFmpeg 9.1).
- **Enhancements**: Added `predictNextPlayableTrackId` (Play Next LIFO, exclusions, Repeat One/All without mutating Shuffle) and preserved `RemotePlaybackBuffer` across track switches on the same Host/owner for Dual-Buffer & Smart Previous Cache reuse.
- **Live Transition Benchmarks**: `PHYSICAL_BENCHMARK_REQUIRED` on real Host/Client network.

## G. Automated Validation (After Final Edit)
- `npm run lint` (`tsc --noEmit`): **PASS**
- `npm run build` (`electron-vite build` + `verify-build.mjs`): **PASS**
- `electron-vite build --config electron.vite.nrc04.config.ts`: **PASS**
- `npm run codecs:verify`: **PASS**
- `npm run smoke:electron`: **PASS** (`packaged=false`, `electron=45.4.1`)
- Packaged `NOT.exe` smoke (`DOREMI_SMOKE_TEST=1`): **PASS** (`DOREMI_SMOKE_OK`, `exit 0`)
- Integrated Targeted Node Suite (10 files): **36 PASS / 0 FAIL** (`uxr-fix1-unified-playback`, `uxr-fix1-startup-and-cache`, `uxr-fix1-client-exclusion`, `uxr-fix1-intelligent-transition`, `uxr-stage1`, `uxr-stage2`, `phase66-remote-playback-buffer`, `phase63-remote-playback-e2e`, `phase2-playback-queue` [Shuffle perf `28.8ms`], `audio-fidelity-audit`)
- FFmpeg Transition & Warmup Suite (`tests/phase667-fix4-transition-and-warmup.test.ts` with FFmpeg 9.1): **9 PASS / 0 FAIL**

## H. Integrated UAT Build
- **Artifact Path:** `qa/packaged/uxr-fix1-integrated-uat/win-unpacked/NOT.exe`
- **Executable SHA-256:** `AC81AAC99641AC9E399578589A5B9084C2905A822B7B49817BA8BA79184CDE58`
- **Production Identity Preserved:** `NOT.exe`, `NỐT`, `com.losslessplayer.desktop` / `com.notmusic.desktop`, `build/icon.ico`, `nrc04/addon.node`.

## I. Final Verdict
`UXR_FIX1_PRODUCT_OWNER_UAT_PASS` (50/50) · Final Packaged Candidate: `UXR_FIX1_FINAL_PACKAGED_UAT_READY`
