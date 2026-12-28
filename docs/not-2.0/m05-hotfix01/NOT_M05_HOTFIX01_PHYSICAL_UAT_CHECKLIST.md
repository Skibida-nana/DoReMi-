# NỐT 2.0 — M05-HOTFIX-01 Physical UAT Checklist (Honor X9e Pro + Windows PC)

**Status:** `PHYSICAL_PENDING` (No physical Honor X9e Pro attached via `adb devices -l` during automated verification).  
**Artifacts to Test:**
- Windows: `qa\packaged\not-2.0-m05-hotfix01-connect-reliability\windows\not-2-m05-hotfix01.exe` (or `NOT-2.0-M05-Hotfix01-x64-setup.exe`)
- Android: `qa\packaged\not-2.0-m05-hotfix01-connect-reliability\android\not-android-m05-hotfix01-debug.apk`

## Mandatory Physical Test Matrix (`NET-01`..`NET-18`)

| ID | Scenario | Automated / Emulator | Physical Status | Owner Steps |
|---|---|---|---|---|
| `NET-01` | Pairing via LAN discovery | Emulator PASS | `PHYSICAL_PENDING` | Start Host on Windows, open Connect on Honor X9e Pro, tap discovered Host. |
| `NET-02` | Pairing via QR camera & QR image | JSON PASS | `PHYSICAL_PENDING` | Scan QR from `ServerPage` -> `Ghép nối thiết bị` using Honor X9e Pro camera + saved PNG. |
| `NET-03` | Host IP change while Client connected | Emulator PASS | `PHYSICAL_PENDING` | Change Windows Wi-Fi/DHCP IP; confirm Android stays connected without re-pairing. |
| `NET-04` | Host IP change during active playback | Emulator PASS | `PHYSICAL_PENDING` | Change Windows IP while FLAC/ALAC is playing; confirm playback continues/recovers. |
| `NET-05` | Host restart silent reconnect | Emulator PASS | `PHYSICAL_PENDING` | Close and reopen Windows Host; confirm Android reconnects silently. |
| `NET-06` | Android restart | Emulator PASS | `PHYSICAL_PENDING` | Force-close/reboot Honor X9e Pro; confirm paired Host remains and reconnects. |
| `NET-07` | Router DHCP lease renewal (new IP) | `NOT_RUN` | `PHYSICAL_PENDING` | Assign a new DHCP IP on router (`192.168.0.x -> 192.168.0.y`) and verify manual & auto reconnect. |
| `NET-08` | Windows sleep / resume | `NOT_RUN` | `PHYSICAL_PENDING` | Sleep Windows PC 2+ minutes, wake, confirm network watcher refreshes SAN & mDNS. |
| `NET-09` | Android Wi-Fi off -> on | Emulator PASS | `PHYSICAL_PENDING` | Toggle Honor X9e Pro Wi-Fi off/on; verify state transitions `Network Unavailable -> Reconnecting -> Connected`. |
| `NET-10` | Android Wi-Fi -> 4G/5G | `NOT_RUN` | `PHYSICAL_PENDING` | Switch to 4G/5G; verify WAN stays frozen and app does not fake `Connected`. |
| `NET-11` | Android 4G/5G -> Wi-Fi return | `NOT_RUN` | `PHYSICAL_PENDING` | Return to home Wi-Fi; verify automatic/single-tap LAN recovery without re-pairing. |
| `NET-12` | Real 24-hour elapsed reconnect | `NOT_RUN` | `PHYSICAL_PENDING` | Leave paired for 24h real time, then resume playback without re-pairing. |
| `NET-13` | 20× consecutive reconnects | Emulator PASS | `PHYSICAL_PENDING` | Repeat disconnect/reconnect 20 times on physical Wi-Fi. |
| `NET-14` | Zero duplicate Host or Client records | Emulator PASS | `PHYSICAL_PENDING` | Confirm Honor X9e Pro appears exactly once in Windows Host device list after IP changes. |
| `NET-15` | Revoke actively streaming device | Emulator PASS | `PHYSICAL_PENDING` | Click `Thu hồi` on Windows while Honor X9e Pro plays; confirm immediate stop & `DEVICE_REVOKED`. |
| `NET-16` | 2-hour continuous physical playback | `NOT_RUN` | `PHYSICAL_PENDING` | Stream FLAC/ALAC continuously for 2h on Honor X9e Pro. |
| `NET-17` | 100× play/seek/skip operations | Emulator PASS | `PHYSICAL_PENDING` | Spot-check rapid seek/next/prev on physical Honor X9e Pro. |
| `NET-18` | 30× physical lock/unlock screen | `NOT_RUN` | `PHYSICAL_PENDING` | Lock/unlock Honor X9e Pro 30 times during Host streaming. |
