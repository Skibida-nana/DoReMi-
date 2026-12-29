# NỐT 2.0 — M05–M06 Visual Regression Report (R16)

All 14 screenshots were captured on the final packaged artifacts (`not-2-m05-m06-integrated.exe` and `not-android-m05-m06-integrated-debug.apk`) with `ready: true` verified on Windows and `POST_NOTIFICATIONS` granted on Android (`NOT_Phone_QA`), then audited by an independent read-only visual auditor.

## 1. Windows WebView2 Captures (`docs/not-2.0/m05-m06-integrated/screenshots/windows/`) — **7/7 PASS**
- `01-home-dark.png`: Real populated Dark Home ("Nghe gì hôm nay?", featured collection + 3-column "Chọn nhanh"), clean spacing.
- `02-home-light.png`: Real Light Home with sidebar & MiniPlayer, clean hierarchy.
- `03-playlists-editorial.png`: Editorial 5-card Playlist Gallery (`YOUR MUSIC / YOUR WORLD` giant typography) preserved 100% per Heritage Lock.
- `04-now-playing-standard-alac.png`: Standard Now Playing (`(bé)` by `Ngọt`, `ALAC 16-bit/44.1kHz`) with full-width SoundCloud-style Static Waveform bars above controls.
- `05-now-playing-focus-vinyl.png`: Focus Vinyl with tonearm, radial arc spectrum, and right typography/controls preserved 100%.
- `06-now-playing-orbital.png`: Orbital mode with centered vinyl, 360° orbital ring, and symmetric horizontal soundwave wings.
- `07-server-host-running.png`: NỐT Connect Host running (`LAN Direct HTTPS + TLS Pinning`, Tailscale card marked `DISABLED`/frozen).

## 2. Android Emulator Captures (`docs/not-2.0/m05-m06-integrated/screenshots/android/`) — **Real UI Rendered (0 Clipping / 0 Overlap)**
- `01-android-home.png`: Real UI rendered; old `"Đang khám phá theo metadata..."` blurb is **absent**; first viewport displays header + onboarding card above Bottom Nav.
- `02-android-miniplayer.png`: MiniPlayer renders cleanly above Bottom Nav with horizontal Static Waveform strip and **no live circular bars**.
- `03-android-standard-portrait.png` & `07-android-standard-landscape.png`: Balanced Portrait cadence (dead gap removed) and clean 2-column Landscape split with zero clipping.
- `04-android-focus-vinyl-lyrics-off.png` & `05-android-focus-vinyl-lyrics-on.png`: Disc size & upper position **100% locked** (`828×828`, `top: -210`); `Lyrics` toggle activates without shifting disc or unmounting `[data-testid="mobile-focus-arc-spectrum"]`. (Note: 4s synthetic fixture was paused at `0:00` without embedded lyrics, so live arc bars and multi-line Vietnamese lyrics require Honor X9e Pro Physical UAT.)
- `06-android-orbital.png`: Centered vinyl + 360° ring + bottom controls render cleanly without overlap (live horizontal wings require active playback on real tracks during Physical UAT).
