# NỐT 2.0 — M04-R20 UX Parity Report (20 Core Journeys)

| # | User Journey | Stable v1.2.0 | M04-R20 Tauri | Status |
|---|---|---|---|---|
| 1 | Launch app (`NỐT`) | Main window `#080A0F` -> Home | Main window `#080A0F` -> Home (`445 ms` cold) | **PASS** |
| 2 | Resume / view last session | Paused restore, no surprise play | Rust `SessionStore` paused restore | **PASS** |
| 3 | Search tracks (Vietnamese) | `SearchPage` instant results | `not-storage` folded Vietnamese search | **PASS** |
| 4 | Open Library | Sidebar `Thư viện nhạc` (1 click) | Sidebar `Thư viện nhạc` (1 click) | **PASS** |
| 5 | Select Album | `AlbumDetailPage` | `AlbumDetailPage` via Rust SQLite | **PASS** |
| 6 | Open Playlist Gallery | Sidebar `Playlist` (1 click) | `PlaylistsPage` 7-card Editorial Gallery | **PASS** |
| 7 | Play track | Audio playback starts | Rust `PlaybackEngine` WASAPI starts | **PASS** |
| 8 | Open Now Playing | Click MiniPlayer / Sidebar (1 click) | `NowPlayingPage` Standard mode | **PASS** |
| 9 | Switch listening modes | Standard <-> Focus Vinyl <-> Orbital | Identical mode switcher + GPU transition | **PASS** |
| 10 | Open Queue | Click Queue button -> `QueueDrawer` | `QueueDrawer` slides over cleanly | **PASS** |
| 11 | Next / Previous track | Transport / SMTC / Media keys | Single `QueueAuthority -> PlaybackEngine` | **PASS** |
| 12 | Seek | `HybridWaveformSeekBar` / Vinyl arc | Rust waveform peaks + `audio_transport('seek')` | **PASS** |
| 13 | Open Quick EQ | Popover on MiniPlayer / Now Playing | `QuickEqPopover` synced to Rust DSP | **PASS** |
| 14 | Switch Theme (Dark/Light/OS) | `SettingsPage` -> instant CSS vars | `SettingsPage` + `shell_set_window_theme` | **PASS** |
| 15 | Change Background | Dynamic / Solid / Gradient / Custom | `preferences_update` + `lossless-media://profile/background` | **PASS** |
| 16 | Adjust Blur / Opacity | `SettingsPage` sliders | Live `--glass-opacity` & blur filter | **PASS** |
| 17 | Open `NỐT Mini` | Floating `364x136` translucent window | Transparent bottom-right `NỐT Mini` (`mini-player:*`) | **PASS** |
| 18 | Fullscreen | `F11` / Maximize button | `window_action('toggleFullscreen')` | **PASS** |
| 19 | Back navigation | `TopHeader` Back/Forward (`Alt+Left`) | `TopHeader` Back/Forward (`Alt+Left`) | **PASS** |
| 20 | Close & Relaunch | Clean exit, 0 residual processes | Clean shutdown, 0 residual processes | **PASS** |
