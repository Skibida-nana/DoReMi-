# ECU-06 — Player Experience Report

- **Phase:** `ECU-06` (Player Experience)
- **Status:** `TECHNICALLY_COMPLETE_AWAITING_UAT_02`
- **Verification:** `npm run lint` PASS; `tests/ecu06-player-experience.test.ts` PASS.

## Summary of Changes

1. **Latest-Wins Preloaded Artwork Crossfade ([use-preloaded-artwork.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/utils/use-preloaded-artwork.ts), [CrossfadeArtwork.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/CrossfadeArtwork.tsx)):**
   - Preloads incoming artwork via `Image()` (`decoding = 'async'`) before swapping.
   - Rapid Next/Previous cancels stale requests using a monotonic `latestReqIdRef` (latest-state-wins).
   - Releases `previousUrl` after crossfade completion (`480ms` in Full/Balanced, `180ms` in Lite, `0ms` instant in Reduced).
   - Falls back to `DEFAULT_DOREMI_ARTWORK_URL` cleanly on load error.
2. **Track Information & Mini Player Transitions ([MiniPlayer.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/MiniPlayer.tsx), [NowPlayingPage.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/pages/NowPlayingPage.tsx)):**
   - Applied `CrossfadeArtwork` to `mini-player-artwork` and `info-panel-artwork`.
   - Applied `.not-track-info-enter` (`--not-dur-fast`) to track title/artist readouts without layout shifts (`truncate` + `min-w-0` preserved).
   - Applied `.not-mini-player-enter` (`--not-dur-modal`) on Mini Player mount.
3. **Lyrics & Protected Focus Vinyl ([NowPlayingLyricsPanel.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/NowPlayingLyricsPanel.tsx)):**
   - Tokenized active lyric line transition (`--not-dur-overlay`, `--not-ease-standard`) while keeping `memo` strict on `effectiveActiveLyricIdx`.
   - `FocusMinimalLyrics.tsx`, `VinylTurntable.tsx`, `focus-radial-layout.ts`, `vinyl-geometry.ts` (`ADR-057`, `1.8s` spin, tonearm overlap) preserved 100% intact.
