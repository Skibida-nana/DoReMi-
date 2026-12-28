# NỐT 2.0 — M05-HOTFIX-01 E2E & Visual Test Report

## 1. Android Emulator E2E & Stress (`NOT_Phone_QA`, `docs/not-2.0/m05-hotfix01/evidence/m05-hotfix01-emulator-e2e.json`)
- **M01-R11 Backward Compatibility (`637f740` APK):** `PASS` (`connectProbeHost` + `connectEnrollFromPairingPayload` with `doremi-pair` v1).
- **Hardened Hotfix-01 APK (`970CAF4A...`):**
  - `NET-01 / NET-02` Pairing (`doremi-pair` v1): **PASS**
  - FLAC & ALAC Streaming + HTTP `206` Range Seek: **PASS** (`flacPosMs: 967`, `seekPosMs: 1833`, `alacPosMs: 1365`)
  - `NET-03 / NET-04` Live Host IP/SAN Refresh (`REFRESH_NET:192.168.0.188`) during playback: **PASS** (SPKI & `hostId` preserved, `clientStatus: connected`)
  - Host Shuffle (`host-shuffle-independent`): **PASS** (`5` tracks)
  - `NET-17` 100× Play/Seek/Skip/Pause Operations: **PASS** (`2662 ms`)
  - `NET-05` Host Restart Silent Reconnect: **PASS** (`sameHostId: true`, `sameSpki: true`)
  - `NET-13 / NET-14` 20× Consecutive Reconnects & Zero Duplicate Devices: **PASS** (`842 ms`, `deviceCount: 1`)
  - `NET-09` Android Wi-Fi Toggle (`svc wifi disable/enable`): **PASS** (`connected`)
  - `NET-15` Device Revoke Fail-Closed: **PASS** (`disconnected`, `AUTH_REVOKED`)
  - `NET-06` Android Cold Relaunch: **PASS** (`pid: 3663`, `amStatusOk: true`)
  - Android ANR Count: **`0`**

## 2. M05 Residual R12 Visual & ALAC Verification (`docs/not-2.0/m05-hotfix01/evidence/m05-hotfix01-alac-and-visual.json`)
- All **6/6** WebView2 captures (`01-home-dark`..`06-server-host-running`) reported **`ready: true`** and **`errAlacDecode: false`**.
- `06-server-host-running.png` confirmed `route: "server"` rendering the real NỐT Connect `ServerPage` Host UI (`Đang phát trong mạng nhà`, `LAN Direct`).
- Read-only visual audit confirmed M04-R20 Design Heritage Lock preserved (`0` white-box artifacts, `0` QA labels).
