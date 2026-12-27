# NỐT 2.0 — M04 Search & Query Report

**Module:** `native/crates/not-storage/src/search.rs` | **Tests:** `m04_search_collections_queue_session.rs` (3/3 PASS)

## 1. Vietnamese & Unicode Normalization
- Search indexes normalized folded columns (`title_folded`, `artist_folded`, `album_folded`, `genre_folded`) using `unicode-normalization` NFD stripping + `đ/Đ -> d` mapping.
- Original display tags remain untouched in SQLite and UI.
- Verified on real M00 882-track DB: querying `den` matches `Đen`, `đến`, `đen` (15/15 matching tracks rendered cleanly in WebView2 screenshot `03-m04-library-search-vietnamese.png`).

## 2. Filtering, Pagination & 10K Scale Benchmark
- Filters: All, Local, Host, Available/Unavailable, Format/Codec, Album, Artist, Playlist.
- Deterministic `ORDER BY` pagination (`limit`/`offset`) prevents duplicate or skipped rows across pages.
- **10,000-track benchmark (`BENCH_10K` in `not-storage-tests.log`):**
  - Seed 10,000 tracks (transaction): `437.22 ms`
  - Vietnamese folded search over 10,000 tracks: `12.74 ms`
  - Paginated query (`limit = 50`): `34.58 ms`
