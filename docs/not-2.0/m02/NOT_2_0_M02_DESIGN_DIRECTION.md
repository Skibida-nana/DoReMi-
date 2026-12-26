# NỐT 2.0 M02 — Three Original Design Directions (M02-U03)

> **[POST-G02 PRODUCT OWNER RULING — `M03-D00` (2026-12-27)]:**
> - **Concept A / B / C Status:** **`RESEARCH_REFERENCES_ONLY`** (preserved intact for historical & ergonomic reference; **never** used as wholesale production UI replacements).
> - **Full Concept Replacement:** **`REJECTED`**.
> - **Official Direction:** **`NỐT DESIGN EVOLUTION — Kế thừa bản sắc, cải tổ trải nghiệm`** (`APPROVED`).
> - **Protected Design Components:** **`LOCKED`** under [`../NOT_2_0_DESIGN_HERITAGE_LOCK.md`](../NOT_2_0_DESIGN_HERITAGE_LOCK.md) & [`../NOT_2_0_DESIGN_DECISION_LEDGER.md`](../NOT_2_0_DESIGN_DECISION_LEDGER.md).
> - **`IA-DEC-01..03`:** **`NOT_AUTO_APPROVED`** (pending explicit item-level evaluation prior to M06).

## 1. Shared Brand Soul & Non-Negotiable Guardrails
All three concepts inherit NỐT's identity (`nốt.` / `n.`, warm-stone signature `.` `#A69B87`, offline-first personal music ownership) and **100% of Protected Features**:
- Editorial 7-Card 2D Playlist Gallery + Giant Typography (`YOUR MUSIC / YOUR WORLD`).
- Three distinct Now Playing modes (**Standard**, **Focus Vinyl** with FIX3 curved-arc lyrics + 260-bar spectrum, **Orbital** with 360° ring + left-shift lyrics) — **no 4th mode**.
- Hybrid Static Waveform SeekBar & Android Live Waveform MiniPlayer.
- Zero clones of Spotify, Apple Music, Poweramp, ZYX, or NiQMelo.
- Zero purple AI-slop gradients, zero `Sparkles` icons, zero card-in-card dashboard noise.

What separates Concept A, Concept B, and Concept C is **spatial architecture, primary user mental model, visual hierarchy, and listening ritual** — not merely color or font swaps.

---

## 2. Concept A — Editorial Listening Room *(Curated Personal Archive)*

### Art Direction (5 Lines)
- **Product:** A quiet personal music archive that treats local lossless albums and playlists like a curated vinyl & print collection.
- **Character:** Literary, unhurried, warm, gallery-calm.
- **World:** Archival linen paper (`#F7F4EE`), matte charcoal vinyl sleeves (`#161513`), warm brass/stone ink (`#A69B87`).
- **Moments:** (1) Full-bleed **Editorial 7-Card Playlist Gallery** over giant serif/grotesque typography on Home; (2) Asymmetric magazine-spread Album Details & Standard Now Playing where cover art commands half the viewport.
- **Signature:** Hairline chapter rules + warm-stone period (`.`) marking the active collection or playing line.

### Structural & Experience Architecture
- **Home:** Opens directly into **Resume Strip** (single quiet line with artwork thumb + Play) above the **Editorial 7-Card Gallery**, followed by an asymmetric **Curated Shelf** (1 wide featured album spread + 3 compact recent sleeves — never uniform 4-column card grids).
- **Library:** Magazine-index rhythm — large quiet section heading, unified 1-row Source + View switcher (`Tất cả · Máy này · Host`), clean horizontal hairline track list (`56px` desktop / `64px` Android) with generous breathing room and right-aligned `tabular-nums` format/duration.
- **Playback Modes:**
  - *Standard:* Asymmetric 55/45 split — large crisp square album print on left, clean editorial title/lyrics/waveform on right.
  - *Focus Vinyl:* Preserved FIX3 curved-arc lyrics + matte charcoal/paper platter; quiet 5-button primary transport with secondary utilities tucked cleanly.
  - *Orbital:* Gallery-centered 360° reactive ring with ultra-quiet hairline metadata below and non-occluding top error toast.
- **Connect:** Calm "Listening Room Bridge" view — single Host/Client card with clear source summary (`882 bài · LAN sẵn sàng`) and collapsible `Nâng cao` disclosure.
- **Android Adaptation:** Editorial 136px album header, 4-tab bottom bar (`Trang chủ · Thư viện · Tìm kiếm · Kết nối`), generous `48dp` touch zones, portrait MiniPlayer with crisp bottom scrim.

---

## 3. Concept B — Analog Listening Experience *(Tactile Sanctuary & Ritual)*

### Art Direction (5 Lines)
- **Product:** A tactile hi-fi listening sanctuary built around physical playback presence, album sleeves, and restrained analog craft.
- **Character:** Grounded, warm-tactile, atmospheric, focused.
- **World:** Brushed obsidian aluminum (`#121213`), warm tungsten lamp glow (`#C8A26A` accent strictly on active needle/progress), matte ivory paper (`#F4F2EC`) in Light Mode.
- **Moments:** (1) **Focus Vinyl** as a physical platter & damped tonearm ceremony with FIX3 arc-following lyrics; (2) **Orbital** as a dark-room acoustic resonance ring where music energy drives the space without drowning controls.
- **Signature:** A subtle hairline analog needle/progress notch and warm amber-stone active-play dot (`.`) — restrained modern hi-fi, **never skeuomorphic retro wood/VU-meter clichés**.

### Structural & Experience Architecture
- **Home:** **Now-Spinning / Resume Hero Stage** takes center-top prominence (tactile sleeve + live waveform preview + 1-click jump to Focus Vinyl/Orbital), with the protected **Editorial 7-Card Gallery** anchored as a sleek horizontal vinyl-crate ribbon below.
- **Library:** **Sleeve-First Split View (Desktop)** — left vertical album/artist crate selector + right focused tracklist with integrated quick-play & subtle acoustic format tags (`FLAC 24/96`); compact sleeve-cards + clean list on Android.
- **Playback Modes (Elevated Contrast Between All 3):**
  - *Standard:* Focused dark/ivory studio framing — elevated sleeve shadow, full-width tactile waveform scrubber, synchronized lyrics drawer.
  - *Focus Vinyl:* Hero experience — weighted platter motion, authentic groove sheen, 260-bar arc spectrum, protected FIX3 radial multiline lyrics with pristine contrast in both Dark & Light Mode.
  - *Orbital:* Distinct atmospheric mode — deep vignette canvas (neutral fallback when cover missing — zero purple donut!), 360° live spectrum ring, left-shift lyrics dock.
- **Connect:** Framed as **Hi-Fi Transport Link** — direct status indicator (`LAN Direct · TLS đã ghim`), instant QR/code card, zero technical sprawl unless expanded.
- **Android Adaptation:** Gesture-first swipe between Standard / Focus / Orbital, curved rim scrubber on Focus Vinyl portrait & landscape with guaranteed contrast on Light Mode top scrim.

---

## 4. Concept C — Personal Music Studio *(High-Efficiency Local + Host Library Workspace)*

### Art Direction (5 Lines)
- **Product:** A precision personal music library workspace for listeners managing large local + Windows Host lossless collections with zero friction.
- **Character:** Exact, swift, structured, calm-technical.
- **World:** Precision matte graphite (`#141416` dark / `#FAFAFA` light), cool titanium hairline dividers, crisp Warm Stone (`#A69B87`) / Forest-Emerald (`#4CC38A` live signal) strictly for status & active track.
- **Moments:** (1) **Split-pane Library + Contextual Inspector / Queue** enabling instant triage, multi-select, source switching (`Local ↔ Host`), and signal-path peek; (2) High-precision Hybrid Waveform + 32-band / 260-bar spectrum telemetry.
- **Signature:** Crisp monospace keycaps (`Ctrl K`, `1/2/3`) and tabular lossless provenance pills (`FLAC · 24/96 · WASAPI`) that appear strictly in context—never as noisy audiophile gauges.

### Structural & Experience Architecture
- **Home:** Opens directly into **Quick Resume + Unified Source Status Strip** (`Máy này: 882 bài · Host LAN: Sẵn sàng`) + **Recent Albums** + protected **Editorial 7-Card Gallery** below for collection discovery.
- **Library (Hero Experience):** Desktop **3-column adaptive workspace** (Collapsible Nav Rail + Dense Virtualized Library Table with 1-row unified Source/Search/Sort bar + optional Right Contextual Queue / Track Provenance Inspector). Zero stacked nested pill cards. Android collapses cleanly into 2-row header (`Source Chip + Search` → `Fade Tabs`) showing 7+ tracks above the fold.
- **Playback Modes:**
  - *Standard:* Clean 2-pane studio view with lossless Signal Path summary (`FLAC 24/96 → Bypass → WASAPI Exclusive`), instant Quick EQ A/B, full waveform, and lyrics tab.
  - *Focus Vinyl & Orbital:* Full protected visual fidelity with instant keyboard (`1`/`2`/`3`) switching and crisp performance-budget toggle (`Motion: Full / Lite / Reduced`).
- **Connect:** Clear **Source Manager** layout — side-by-side Host share status & Paired Clients list with 1-click Revoke, live LAN/Offline state pills, and `Nâng cao` drawer for SPKI/port/rotation.
- **Android Adaptation:** Fast 1-tap `Local / Host` source switcher pill pinned in Library header, thumb-reachable `48dp` Queue & Quick EQ sheets, explicit offline badge (`Máy chủ ngoại tuyến — phát nhạc cục bộ`).

---

## 5. Structural Divergence Matrix (Why These Are 3 Distinct Architectures)

| Dimension | Concept A — Editorial Listening Room | Concept B — Analog Listening Experience | Concept C — Personal Music Studio |
|---|---|---|---|
| **Primary Mental Model** | Curated gallery & album archive | Tactile listening ritual & immersion | Fast local + Host collection workspace |
| **Home Focal Point** | Editorial 7-Card Gallery + Asymmetric Album Spread | Active Sleeve / Resume Stage → Vinyl Crate | Unified Source Resume + Recent Albums + Gallery |
| **Desktop Library Layout** | Wide single-column airy index with chapter headers | 2-pane Sleeve Crate + Tracklist | 3-pane Nav + Dense Virtualized Table + Queue/Inspector |
| **Audio Technical Metadata** | Quiet mono footer only when inspected | Subtle hairline badge in Now Playing | Inline `tabular-nums` provenance chips in Library & Standard |
| **Typography Pairing** | Editorial Display (`Newsreader` / `Fraunces` headlines only) + `Instrument Sans` / `Be Vietnam Pro` | Humanist Sans (`Be Vietnam Pro` / `DM Sans`) + `JetBrains Mono` | Neutral Grotesque (`Geist` / `Inter` / `Be Vietnam Pro`) + `Geist Mono` |
| **Palette World** | Warm Archival (`#161513` / `#F7F4EE`) + `#A69B87` | Obsidian Aluminum (`#121213` / `#F4F2EC`) + `#C8A26A` | Matte Graphite (`#141416` / `#FAFAFA`) + `#A69B87` |
| **Best Fit For** | Album-oriented listeners & aesthetic personalization | Deep evening / Focus Vinyl / Orbital listening | Power library collectors (5k–20k+ tracks) & Host–Android multi-device users |
