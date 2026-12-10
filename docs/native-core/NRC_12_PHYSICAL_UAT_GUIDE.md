# NRC-12 ISDE — Physical Host / Client UAT Guide

**Experimental Build:** `qa/packaged/nrc12/win-unpacked/NOT NRC-12 ISDE Experimental.exe`
**Flag to enable ISDE + ADPO + IRO:** `--nrc12-isde` (or `DOREMI_ENABLE_ISDE=1`)

> [!IMPORTANT]
> Loopback lab tests verify HTTP Range integrity, tail-`moov` 2-request coalescing, and LAN↔Remote handover SHA-256 parity on one PC. Physical two-machine LAN & Tailscale Funnel verification is required before declaring production readiness.

---

## 1. Setup (2 Windows PCs)

1. **Machine A (Host):** Copy `qa/packaged/nrc12/win-unpacked/` and launch `NOT NRC-12 ISDE Experimental.exe --nrc12-isde`.
   - Open **Server** → enable Connect Host, share at least one folder containing **FLAC 24/96** and **ALAC 24/48** (ideally both faststart and EOF-`moov` `.m4a`).
2. **Machine B (Client):** Copy `qa/packaged/nrc12/win-unpacked/` and launch `NOT NRC-12 ISDE Experimental.exe --nrc12-isde`.
   - Open **Server** → pair with Machine A via LAN first, then switch/test Tailscale Funnel Remote HTTPS.

---

## 2. 15-Check Physical UAT Checklist

| # | Check | Expected Result | Status |
| :--- | :--- | :--- | :--- |
| 1 | **Host Idle Footprint** | Host stays quiet on CPU/RAM with Connect enabled and 0 active streams | `[ ]` |
| 2 | **LAN Pairing & Library Browse** | Machine B pairs cleanly and browses Host library with paging | `[ ]` |
| 3 | **FLAC 24/96 LAN Playback Start** | Starts cleanly without stutter; no false `Bit-Perfect` label if shared mode | `[ ]` |
| 4 | **ALAC 24/48 Front-`moov` Start** | Fast startup (`1` probe Range + `1` initial PCM window) | `[ ]` |
| 5 | **ALAC 24/48 Tail-`moov` Start** | Coalesced tail probe (`2` Range requests total, no extra 16-byte RTT) | `[ ]` |
| 6 | **Mid-Track Seek (FLAC & ALAC)** | Seek lands cleanly at target position without audio glitch or hang | `[ ]` |
| 7 | **Next-Track Warmup (`18s..2s`)** | Near track end, next track switches rapidly without stalling current audio | `[ ]` |
| 8 | **Pause / Stop Speculative Cancel** | Pausing or stopping cancels background warmup immediately (no idle network traffic) | `[ ]` |
| 9 | **LAN → Remote HTTPS Handover** | Disabling LAN / switching to Tailscale Funnel continues playback smoothly | `[ ]` |
| 10 | **Remote → LAN Recovery** | Reconnecting LAN upgrades route cleanly without duplicate playback | `[ ]` |
| 11 | **Audio Lab / EQ Stability** | Opening Audio Lab & toggling 10-band / 8-band EQ has no React #185 crash | `[ ]` |
| 12 | **Focus Vinyl & Lyrics (`UI-BACKLOG-01`)** | Verify Machine B Focus Vinyl rotation & multi-line lyrics sync | `[ ]` |
| 13 | **Revoke / Unpair Mid-Stream** | Revoking Machine B on Host halts playback cleanly with clear state | `[ ]` |
| 14 | **Sleep / Minimize Power Check** | Minimizing Client or Host preserves audio (if playing) and lowers GPU/UI load | `[ ]` |
| 15 | **Clean Quit** | Closing Host & Client leaves zero orphan processes (`NOT NRC-12...` / `electron`) | `[ ]` |

---

## 3. Recording Results

Record Machine A/B specs, observed startup/seek feel, and any failures in `.ai-context/ISDE_TASK_STATE.json` (or share directly for Owner Review sign-off).
