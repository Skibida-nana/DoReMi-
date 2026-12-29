# NỐT 2.0 — M05–M06 UI/UX Heritage Audit (R04)

| Surface / Component | Classification | Rationale & Action Taken |
|---|---|---|
| Windows Home, Sidebar, Editorial 7-Card Gallery, Themes, Liquid Glass | **PRESERVE** | Locked by `NOT_2_0_DESIGN_HERITAGE_LOCK.md` and M04-R20; zero structural changes |
| Windows Standard Now Playing Seekbar | **IMPROVE** | Replaced thin range input in `LiveNowPlayingProgressBar` with `HybridWaveformSeekBar` (SoundCloud-style Universal Static Waveform) while preserving Stable v1.2.0 layout |
| Windows Floating Player & NỐT Mini | **IMPROVE** | Upgraded `HybridWaveformSeekBar` peak source, cache cleanup, and static bar clarity |
| Android Focus Vinyl Disc Size & Upper Anchor | **PRESERVE (LOCKED)** | Product Owner confirmed size; locked `discRadiusPx`, `cx`, `cy` across lyrics toggle |
| Android Focus Vinyl Arc Spectrum & Lyrics Layer | **FIX** | Fixed right-skewed arc via symmetric bottom `startAngleRad..endAngleRad`; decoupled lyrics from disc & spectrum |
| Android MiniPlayer Live Circular Waveform | **REJECT / REPLACE** | Removed `MiniPlayerLiveWaveform`; replaced with full-width Static Waveform (`HybridWaveformSeekBar compact`) with bubble-phase touch isolation |
| Android Home Metadata/Privacy Blurb | **CONSOLIDATE** | Removed permanent `"Đang khám phá theo metadata..."` blurb from Home; moved privacy note to Connect Advanced; compacted Featured Mix so music appears in first viewport |
| Android Standard Now Playing Portrait & Landscape | **IMPROVE** | Replaced `justify-evenly` dead gap with balanced `justify-between` Portrait cadence and clean `flex-row` Landscape 2-column layout |
| Dynamic Album Theme (Monochrome Artwork) | **FIX** | Fixed `adaptive-artwork.ts` (`meanPixelSaturation`, neutral `#D4D4D8`/`#52525B`, `s = 0`), `dynamic-color.ts`, `ui-store.ts` (no rainbow seed flash), and Android `MainActivity.kt` artwork CORS header |
