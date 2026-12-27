# NỐT 2.0 — M05 Host Shuffle & Autoplay Report

## 1. Independent Host Shuffle Authority
- `POST /api/v1/playback/shuffle` and `POST /api/v1/playback/recommendations` in `native/crates/not-connect/src/server.rs` read directly from `CatalogProvider` (`StorageCatalogProvider` / `InMemoryCatalogProvider`), exclude `seedTrackId` and `excludeTrackIds`, shuffle via `rand::seq::SliceRandom`, and return `{ ok: true, items, trackIds, total, source: "host-shuffle-independent" }`.
- **Zero interference with Windows local `PlaybackEngine`:** Host Shuffle does not touch `not-windows-audio::PlaybackEngine` or `QueueAuthority`, so Windows desktop local playback and Android remote playback remain completely independent.

## 2. Verification
- Verified in `not-connect-tests.log` (`POST /api/v1/playback/shuffle` -> `ok: true, total: 2`) and `m05-emulator-e2e.json` (`hostShuffle.pass: true`).
