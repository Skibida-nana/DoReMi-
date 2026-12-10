# BIA-01.10 — Physical UAT Checklist (`NỐT` Windows)

**Build:** `v1.1.0` Stable Candidate (`qa/packaged/nrc15b-fix1-stable-candidate/`)  
**Status:** `PHYSICAL_UAT_REQUIRED`

> **Windows Icon Cache Note (if upgrading from a prior `v1.1.0` candidate):**
> If Windows Taskbar or Explorer still shows a cached Electron icon after installing over the previous `v1.1.0` candidate, unpin and re-pin the Taskbar shortcut or run in an elevated/user Command Prompt:
> `ie4uinit.exe -show` (or sign out and sign back in) to refresh the Windows shell icon cache without deleting any app data.

## A — Application Branding
- [ ] `NỐT.exe` displays the NỐT logo in File Explorer.
- [ ] Windows Taskbar displays the NỐT logo (including pinned shortcut).
- [ ] `Alt + Tab` switcher displays the NỐT logo.
- [ ] Desktop Shortcut displays the NỐT logo.
- [ ] Start Menu displays the NỐT logo.
- [ ] Windows Search displays the NỐT logo.
- [ ] Installed Apps (`Settings -> Apps`) displays the NỐT logo.
- [ ] System Tray displays the NỐT logo.
- [ ] Mini Player displays the NỐT logo (no Electron icon).
- [ ] Zero default Electron icons remain on any NỐT surface.

## B — Icon Quality
- [ ] Crisp edges at 100%, 125%, 150%, 200% Windows Display Scaling.
- [ ] No stretching, clipping, or unwanted white/black box background.
- [ ] Clear readability at 16×16 / 20×20 / 24×24 (Taskbar & Tray).
- [ ] Good contrast in both Windows Light Mode and Dark Mode.

## C — Installer & Upgrade
- [ ] `NOT-1.1.0-x64-setup.exe` displays the NỐT logo.
- [ ] Clean install & upgrade over existing `v1.0.0` / `v1.1.0` succeed.
- [ ] No duplicate app entry in Installed Apps.
- [ ] Music library, playlists, settings, themes, custom background, and saved playback session are 100% preserved.

## D — Protected Functions
- [ ] Local FLAC Playback, Play/Pause/Seek, Next/Previous.
- [ ] Native Audio Engine, WASAPI Shared, WASAPI Exclusive, Pure Audio Mode.
- [ ] Graphic EQ & Parametric EQ.
- [ ] Focus Vinyl, Radial Lyrics, Editorial Gallery, Mini Player, Theme Personalization.
- [ ] LAN/Remote Playback and CPU/RAM footprint unchanged.
