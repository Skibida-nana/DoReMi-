# NỐT 2.0 — M05 Physical UAT Checklist (Honor X9e Pro ↔ Windows PC)

1. [ ] Launch `not-2-m05-ecosystem.exe` on Windows PC and open Connect / Server tab; start Rust Host.
2. [ ] On Honor X9e Pro (M01-R11 APK), verify `_doremi._tcp.local.` mDNS discovery finds the Windows Host on the same Wi-Fi LAN.
3. [ ] Pair via QR code or invite code; verify 1 device record appears (no duplicates).
4. [ ] Stream FLAC, ALAC, and MP3 tracks to Honor X9e Pro; verify seek and artwork/lyrics/waveform.
5. [ ] Switch Honor X9e Pro Wi-Fi -> 4G/5G -> Wi-Fi; verify LAN offline state is shown honestly (no WAN tunnel) and reconnects silently on Wi-Fi return.
6. [ ] Leave paired for 24h real-time elapsed, reopen app, verify silent reconnect without re-pairing.
7. [ ] Revoke Honor X9e Pro from Windows Host; verify immediate `403` fail-closed rejection.
