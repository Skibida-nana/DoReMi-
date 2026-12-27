# NỐT 2.0 — M04-R20 Stable UI Parity Report

**Baseline:** Windows Stable v1.2.0 (`daf0901`) | **Candidate:** `not-2-m04-r20-stable-ui.exe`

| Area | Stable v1.2.0 Parity | Notes |
|---|---|---|
| App Shell (`Sidebar` 76px + `TopHeader` `nốt.` + Floating `MiniPlayer`) | **RESTORED** | Identical layout, auto-hide in Now Playing, Back/Forward history |
| Home (`HomePage`) | **RESTORED** | Real discovery (`Nghe gì hôm nay?`, `Chọn nhanh`, mixes) — 0 duplicated Favorites |
| Editorial Playlist Gallery (`PlaylistsPage`) | **RESTORED** | 7-card staggered carousel + `YOUR MUSIC / YOUR WORLD` + real SQLite playlists |
| Standard Now Playing | **RESTORED** | Editorial `CrossfadeArtwork` + lyrics/queue — NO vinyl platter or tonearm |
| Focus Vinyl | **RESTORED** | Left-cropped oversized platter, tonearm, 260-bar arc spectrum, curved lyrics |
| Orbital | **RESTORED** | Centered platter, 360° orbital ring + horizontal spectrum + lyrics drawer |
| Queue, Quick EQ & Audio Lab | **RESTORED** | Popovers/drawers open on demand; zero permanent `RUST QUEUE AUTHORITY` panel |
| QA Separation | **VERIFIED** | Zero `M04 LIBRARY`, `Audio Lab & QA`, `SQLITE V15`, `DEFERRED_M05` in user UI |
| Top-Left White Rectangle Bug | **FIXED** | Fixed `.transparent(true)` + bottom-right positioning on `mini-player` + `backgroundColor` on `main` |
