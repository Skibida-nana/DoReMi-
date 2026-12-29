# NỐT — Antigravity + Codex Cross-Review Report (`NOT_ANTI_CODEX_CROSS_REVIEW.md`)

- **Sprint:** NỐT Android UI/UX Research, Refinement & Engineering Sprint
- **Models & Tools:** Antigravity IDE + OpenAI `codex-cli 0.172.0` (`-s read-only --ephemeral`)
- **Date:** 2026-12-29

---

## 1. Division of Responsibilities

- **Antigravity (Primary Research & Design):** Competitive & HCI research, skill inventory/application, emulator baseline/after capture & geometry/performance instrumentation, shared design tokens (`mobile-design-tokens.ts`, `mobile.css`), UI/UX & native Kotlin implementation (`Commits 1–5` + Round 1/2 fixes), visual QA delegation, and final documentation.
- **Codex (Independent Engineering & Quality Review):** Independent read-only source audit (Round 0), full diff review `488c6c8..78e2119` (Round 1), and post-fix verification `78e2119..99a8f5f` (Round 2), including independent Node.js reproduction scripts and 54-test regression runs.

---

## 2. Chronological Cross-Review Log

### Round 0 — Independent Root-Cause Audit (`codex-logs/round0-audit-and-research.md`)
- **Codex Verified:** All 7 root causes (`AND-UI-01..06`, `AND-PERF-01`).
- **Additional Hidden Risks Discovered by Codex:**
  1. `MainActivity.kt:1556`: Worker overwrote `latestWaveformTrackId`, causing stale workers to hijack active state; `SUPERSEDED` triggered WebAudio whole-file download fallback. → **Adopted:** Monotonic `AtomicLong` `waveformGeneration` + `SUPERSEDED` WebAudio suppression + `Content-Length` pre-check.
  2. `ArtworkCacheManager.kt:102`: Shared `$key.tmp` race + unchecked `compress()`/`renameTo()`. → **Adopted:** UUID temp file + checked `compress()`/`renameTo()`.
  3. `NotConnectClient.kt:345`: `fetchHostArtwork` used `executeWithFailover`, risking transport mutation/rediscovery during thumbnail scroll. → **Adopted:** Read-only non-failover endpoint resolution + cached `SSLSocketFactory`.
  4. `NowPlayingPage.tsx:3172` & `VinylTurntable.tsx:554`: Orbital range input and circular ring fired `onSeek` on every move. → **Adopted:** Preview-during-drag, commit-once-on-release.

### Round 1 — Diff Review (`codex-logs/round1-code-review.md`, `488c6c8..78e2119`)
- **Verdict:** `Changes Requested` (**2 P1 blockers, 9 P2 findings, 0 P0**).
- **P1 Blockers Found by Codex:**
  1. `HybridWaveformSeekBar.tsx:88` + `MobilePlaybackControls.tsx:448`: Inline `onSeekPreview` callback recreated on parent `setDraggingTime`, triggering child `useEffect` reset and **cancelling the drag on frame 1**. → **Fixed in `99a8f5f`:** `onSeekPreviewRef` + `[trackId, duration]`-only reset effect.
  2. `MobilePlaybackControls.tsx:490`: Orbital `<input type="range">` still called `onSeek` on `onChange` during drag. → **Fixed in `99a8f5f`:** `isRangeDraggingRef` + commit on `onPointerUp`.
- **P2 Findings Fixed in `99a8f5f`:**
  - `ArtworkCacheManager.kt`: Isolated `thumb` vs `full` writes; 64 striped locks; removed unsafe `copyTo` fallback.
  - `MainActivity.kt`: `isHostPaired(hostId)` check before native cache hit; gated album-key sharing on `versionHash != "0"`.
  - `LibraryPage.tsx`: Switched both prefetch and visible row `<img>` to `getCoverForTrack(id, 'thumb')`.
  - `MiniPlayer.tsx` & `HybridWaveformSeekBar.tsx`: Enlarged compact waveform & landscape title hit boxes to `>=44px`.

### Round 2 — Verification Review (`codex-logs/round2-verification.md`, `78e2119..99a8f5f`)
- **Verdict:** **Both P1 blockers RESOLVED.** 5 of 8 P2 items resolved; **3 residual P2 items** identified:
  1. `use-track-waveform.ts`: Multiple returning `A→B→A` subscribers spawned duplicate retries and non-`SUPERSEDED` errors could retry. → **Fixed in `6eae74f`:** Preserved `{ bars, superseded }` flag and shared `inFlightWaveformRequests` promise.
  2. `mobile-vinyl-geo.ts`: Landscape & Controls-Hidden branches still had `+26/20` and `+28/18` fluid/thumb overlap risk. → **Fixed in `6eae74f`:** Unified `+36/16` clearance across all 4 branches.
  3. `LibraryBackToTopButton.tsx`: Missed live height changes when `PlaybackErrorBanner` appeared while stationary. → **Fixed in `6eae74f`:** Added `ResizeObserver` on `[data-testid="mini-player-wrapper"]`.

---

## 3. Technical Disagreements & Resolutions

- **Legacy Test `APH-11` (`tests/android-aph-regression.test.ts:38`):** Codex noted `APH-11` failed (`129 !== -138`) at both `78e2119` and `99a8f5f`. Antigravity confirmed `APH-11` asserted pre-M06 disc shrinking on lyrics toggle (`cy = -138`), which was intentionally superseded by the Product Owner's M06 Design Heritage Lock (`cy` must stay locked at `129`). Documented honestly rather than altering the PO-locked geometry.

---

### Round 3 — Windows + Android Host Integration Review (`codex-logs/round3-win-android-integration.md`)
- **Verdict:** `NEEDS_FIX` → **All 6 findings (2 P1, 4 P2) fixed, rebuilt, and re-verified (`cargo test` + `tauri:build` + `14/14` E2E PASS).**
- **P1 Findings Found by Codex & Fixed:**
  1. `not-storage/src/search.rs`: `get_track_by_id` lacked `COALESCE(ti.source_id, 'local') = 'local' AND COALESCE(t.availability_state, 'available') = 'available'`, allowing direct lookup of nonlocal tracks. → **Fixed & tested** (added nonlocal track `404` test across detail/artwork/waveform/stream).
  2. `not-connect/src/server.rs`: Authenticated artwork & waveform responses used `Cache-Control: public`. → **Changed to `Cache-Control: private, max-age=86400`** on `200` and `304`.
- **P2 Findings Found by Codex & Fixed:**
  1. `search.rs`: Aligned SQL hash selection with `extract_track_artwork_bytes` (`embedded_hash` → `folder_hash`), and normalized nullable `t.title`/`t.album` while propagating row errors.
  2. `server.rs`: Added `Semaphore(2)` (`media_decode_semaphore()`) around `spawn_blocking` artwork/waveform decoding so cold bursts cannot compete with playback.
  3. `NOT_WIN_ANDROID_INTEGRATION_REPORT.md`: Documented ADB-reversed loopback scope, `v1.2.0` contract verification scope, and pre-existing `1a05feb` diffs honestly.
