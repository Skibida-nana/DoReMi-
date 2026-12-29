# NỐT Android — Artwork & Scroll Performance Benchmark (`AND-PERF-01`)

- **Test Environment:** Android Emulator `NOT_Phone_QA` (`sdk_gphone64_x86_64`, Android 15 API 35, `1080×2400 @ 420dpi`), 40 tagged FLAC tracks with embedded JPEG covers (5 unique album covers) pushed to `/sdcard/Music/NotQaBench/`, plus 40-track LAN Host (`10.0.2.2:48631`) `/connect-artwork/` benchmark.
- **Source Data:** [`evidence/baseline-metrics.json`](./evidence/baseline-metrics.json) (`488c6c8`) vs [`evidence/after-metrics.json`](./evidence/after-metrics.json) (`1c2b6ef`).

---

## 1. Before / After Benchmark Comparison

| Metric | Baseline (`488c6c8`) | Refined (`1c2b6ef`) | Delta | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **App Total PSS RAM** (`dumpsys meminfo`) | `199.47 MB` (`204,257 KB`) | `156.28 MB` (`160,035 KB`) | **`-43.19 MB (-21.65%)`** | Lower memory footprint from `192px` list thumbnails & RAM LRU cap (`12 MiB`). Earlier `99a8f5f` run measured `138.60 MB`. |
| **Janky Frames %** (`dumpsys gfxinfo`) | `68.42%` (`13 / 19` frames) | `50.00%` (`27 / 54` frames) | **`-18.42 pp`** | Sample sizes differ (`19` vs `54` frames) due to scroll/render count. |
| **Frame Time P90** | `93 ms` | `69 ms` | **`-24 ms (-25.8%)`** | — |
| **Frame Time P95** | `150 ms` | `101 ms` | **`-49 ms (-32.7%)`** | — |
| **Frame Time P99** | `150 ms` | `150 ms` | `0 ms` | Max frame spike unchanged on x86_64 emulator. |
| **LAN Host 40-Track Cold Fetch** | `493 ms` (`first=467`, `p50=468`, `p95=474`) | `536 ms` (`first=522`, `p50=527`, `p95=536`) | `+43 ms (+8.7%)` | Cold path now decodes & writes `192px` JPEG thumbnail to disk cache (`835,790 B`) on first miss. |
| **LAN Host 40-Track Warm Fetch** | `5 ms` (`first=1`, `p50=4`, `p95=4`) | `10 ms` (`first=5`, `p50=6`, `p95=7`) | `+5 ms` (still `<=10 ms` total) | Near-instantaneous (`<=7 ms` P95) for all 40 items. |
| **LAN Host Errors (`errCount`)** | `0` | `0` | `0` | 100% reliability (`40/40` ok). |

---

## 2. Kotlin Multi-Tier Artwork Cache Telemetry (Post-Refinement `1c2b6ef`)

Captured directly via `NotConnectArtworkBridge.getCacheStats()` after the Library scroll & 40-track LAN Host benchmark:

| Telemetry Field | Measured Value | Limit / Configuration |
| :--- | :--- | :--- |
| `memoryHits` | `11` | `LruCache` bounded at `12,582,912 B` (`12 MiB`) |
| `diskHits` | `0` | Fresh `pm clear` install; disk hits populate on app restart |
| `networkFetches` | `40` | 40-track LAN cold fetch pass (`32,190,176 B` downloaded) |
| `dedupHits` | `0` | Sequential/per-track IDs in synthetic Host test; album-key dedup activates when `albumId` + `artworkRevision` are present or requests overlap in-flight |
| `memoryCacheBytes` | `835,790 B` (`~816 KiB`) | `6.6%` of `12 MiB` budget |
| `diskCacheBytes` | `835,790 B` (`~816 KiB`) | `1.2%` of `64 MiB` (`67,108,864 B`) budget |

---

## 3. Pipeline Improvements Implemented (`5c53e21`, `99a8f5f`)

1. **WebView HTTP Cache Enabled:** Replaced `WebSettings.LOAD_NO_CACHE` with `LOAD_DEFAULT` in `MainActivity.kt` so `<img src>` artwork URLs are cached across scroll-back and route changes.
2. **Tiered Thumbnail Sizing & RAM/Disk LRU:** `NotConnectArtworkBridge.kt` downsamples list thumbnails to `192px` (`full` mode `768px`) off the UI thread, caches compressed thumbnails in a `12 MiB` RAM `LruCache` and `64 MiB` Disk cache, and exposes `getCacheStats()`.
3. **Album-Key Deduplication & Pinned SSL Cache:** Added single-flight in-flight deduplication and album-key cache aliasing (`albumId + artworkRevision`, avoiding cross-album collision when `albumId` is empty) plus a cached `SSLSocketFactory` per Host SPKI fingerprint.
4. **Read-Only Host Fetch & Virtualized Prefetch:** Removed unsolicited `artwork=prefetch` side-effect writes during list rendering; added bounded viewport-adjacent prefetch and memoized `LibraryPage` slice updates.
5. **Honest Benchmark Limitations:** Emulator runs `x86_64` software/host-GPU rendering with 40 tracks (5 unique covers). Large-library (`500+` tracks) and real Honor X9e Pro hardware GPU scroll profiling remain `NOT RUN / OWNER UAT REQUIRED`.

---

## 4. Post-Host-Optimization LAN Benchmark (Section 25 — `256px` Thumb + `artworkHash` Dedup)

After fixing the Windows Host (`not-storage` `artwork_hash` + `not-connect` `256px` JPEG thumbnail downscaling & `artwork_hash:size` LRU cache) and re-running the 40-track LAN Host benchmark on `NOT_Phone_QA`:

| Metric | Before Host Fix (`488c6c8`) | After Host Fix (`not-2-win-android-refinement.exe` + `a7fa244`) | Delta |
| :--- | :--- | :--- | :--- |
| **Bytes Downloaded (40 tracks)** | `32,190,176 B` (`~30.7 MiB`) | **`73,515 B` (`~71.8 KiB`)** | **`-99.77%` (`438×` smaller)** |
| **Network Fetches** | `40` | **`5`** (1 per unique album cover) | **`-87.5%`** |
| **Album Dedup Hits** | `0` | **`25`** | **`+25`** |
| **Kotlin Memory Hits** | `11` | **`15`** | **`+4`** |
| **Cold / Warm 40-Track Load** | `536 ms` / `10 ms` | **`245 ms` / `1 ms`** | **`-54.3%` / `-90.0%`** |
