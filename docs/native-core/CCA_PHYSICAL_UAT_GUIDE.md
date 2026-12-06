# CCA-15 — Physical Two-Machine UAT Guide (NỐT Tauri CCA Experimental)

**Artifact:** `qa/packaged/nrc14-cca/NOT NRC-14 CCA Experimental.exe` (`SHA-256: 7A31E2BFEFD80D28A80FF153D005E59FD8A3F88C3F567A7ECAD5A4ACFFA68F05`)  
**Profile:** `com.losslessplayer.nrc14.tauri.cca` (`%LOCALAPPDATA%\com.losslessplayer.nrc14.tauri.cca\`, isolated from Windows Stable and FIX5-R2)  
**Sidecar Requirement:** Keep the `sidecar/` folder next to `NOT NRC-14 CCA Experimental.exe` (includes `node.exe`, `connect-sidecar.cjs`, and runtime `node_modules`). No Node.js or Rust installation required.

---

## Pre-Flight & Isolation Notes
1. Do **not** run Windows Stable NỐT Host on the same machine/port (`48620`) simultaneously unless you change the experimental Host port in Connect Settings.
2. On **Machine A (Host)** and **Machine B (Client)** on the same private LAN Wi-Fi/Ethernet, launch:
   ```powershell
   & "qa\packaged\nrc14-cca\NOT NRC-14 CCA Experimental.exe"
   ```

## Focused Two-Machine UAT Matrix (20 Scenarios)
### Group A — Host Lifecycle (Machine A)
1. **A1:** Open **Kết nối (Connect)** → confirm the `"chưa hỗ trợ trên bản thực nghiệm Tauri PoC"` message is gone.
2. **A2:** Add a music folder in **Nguồn chia sẻ** → click **Bắt đầu phát (Start Host)** → confirm `STANDBY` / `ACTIVE` with real LAN IP and port (`48620`).
3. **A3:** Click **Dừng phát (Stop Host)** → confirm `STOPPED` and port cleared. Restart Host.

### Group B — LAN Discovery, Pairing & Streaming (Machine A ↔ Machine B)
4. **B1:** On Machine B, click **Tìm Host trong LAN** → confirm Machine A appears via mDNS `_doremi._tcp.local`.
5. **B2:** On Machine A, create QR invitation → scan/paste pairing payload on Machine B → confirm SPKI fingerprint matches and pairing succeeds.
6. **B3:** Browse Machine A's Library on Machine B → verify tracks, albums, artists, and artwork load without exposing Host local file paths.
7. **B4–B7:** Play **FLAC 16/44.1**, **FLAC 24/96**, **ALAC `.m4a`**, and **WAV** from Machine A → verify smooth playback, **Seek**, **Next/Previous**, and **Lyrics** display.

### Group C — Cross-Runtime Interoperability
8. **C1 (Electron Host → Tauri Client):** Run Electron v1.0.0 Host on Machine A, connect Tauri CCA Client on Machine B → verify pairing, library, FLAC/ALAC playback, and seek.
9. **C2 (Tauri Host → Electron Client):** Run Tauri CCA Host on Machine A, connect Electron Client on Machine B → verify pairing, library, FLAC/ALAC playback, and seek.

### Group D — Remote HTTPS & Handover (Optional / Only If Tailscale Funnel Authorized)
10. **D1:** On Machine A (with Tailscale Funnel already authorized), enable Remote Access → connect Machine B from a mobile hotspot → verify FLAC/ALAC streaming and seek.
11. **D2:** Switch Machine B from LAN to Hotspot while paused → verify playback position and paused state are preserved (no unexpected autoplay).

### Group E — Security, Power & Cleanup
12. **E1:** Revoke Machine B from Machine A's device list → confirm Machine B is immediately blocked from library & streaming.
13. **E2:** Close both apps → open Task Manager → confirm **0** orphan `NOT NRC-14 CCA Experimental.exe` or `node.exe` sidecar processes remain.
