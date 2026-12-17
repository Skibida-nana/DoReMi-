# ECU_REQUIREMENTS.md — NỐT v1.2.0 Product & Technical Requirements

## 1. Non-Negotiable Constraints
- Preserve Windows v1.1.0 Stable (`G:\Source code DoReMi`), Android (`G:\NOT-Android`), and user data (`library.db`, playlists, settings).
- Preserve Focus Vinyl (`ADR-057`), Editorial 7-Card Gallery, and all verified audio formats/modes.
- No fake `Bit-Perfect` labels, no fabricated historical listening data, no external AI APIs, no plaintext OAuth tokens.
- Audio playback stability (P0) always takes priority over UI animations (P2) and Cloud background sync.

## 2. Pillar A — NỐT Motion System
- Unified motion tokens (`duration`, `easing`, `spring` presets) using GPU-composited `transform` and `opacity`.
- 5-mode Adaptive Motion Engine (`Auto`, `Full`, `Balanced`, `Lite`, `Reduced`), suspending non-essential loops when hidden/minimized.
- Interruptible transitions; 60 FPS target on capable hardware; zero audio underruns caused by UI animations.

## 3. Pillar B — NỐT Recap & Listening Intelligence
- Source-agnostic, durable listening event tracking (Local, LAN, Remote HTTPS, Google Drive).
- Accurate active listening time excluding pause, buffering, seek, and network retry.
- Qualified play rule (`>= 30s`, or `>= 50%` for tracks `< 60s`).
- Monthly, Seasonal/Quarterly, Yearly (`YOUR YEAR IN MUSIC` / `Một năm. Vạn nốt nhạc`), Custom range, All-time, and Historical Archive.
- NỐT Audiophile Recap (Lossless vs Hi-Res, format/sample-rate/bit-depth distribution, Shared vs Exclusive, DSP/EQ, source breakdown).
- Deterministic local Listening Personality (10 archetypes with minimum data threshold & confidence).
- Full-screen editorial storytelling (up to 20 data-gated slides), auto-playlists, PNG poster export (9:16, 1:1, 16:9), and Private Listening / History Delete / Export controls.

## 4. Pillar C — Google Drive Cloud Music
- Personal Google Drive connection via System Browser OAuth 2.0 + PKCE + Loopback IP (`127.0.0.1`).
- Multi-folder selection, incremental `changes.list` sync, metadata/artwork/lyrics extraction, offline metadata browsing.
- Direct original-file streaming via HTTP `Range` (`206`) without forced transcoding; adaptive buffering, retry, and token refresh mid-playback.
- Separate temporary LRU playback cache vs user-requested offline downloads; never delete/modify remote Drive files.
- Unified Library integration (`All Music`, `Google Drive`, `Offline` filters; canonical vs source identity) and minimal Settings UI (`Settings → Music Sources → Google Drive`).
