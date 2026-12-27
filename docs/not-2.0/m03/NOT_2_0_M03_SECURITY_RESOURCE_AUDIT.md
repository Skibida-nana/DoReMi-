# NỐT 2.0 — M03 Security & Resource Audit (`NOT_2_0_M03_SECURITY_RESOURCE_AUDIT.md`)

- **Checkpoint:** `M03-R10`
- **Evidence:** [`m03-r10-security-audit.json`](evidence/m03-r10-security-audit.json)

## 1. Security & Isolation Controls Verified

| Control | Verification Method | Result |
|---|---|---|
| **Least-Privilege Capabilities** | Inspected `default.json` (13 perms) & `mini-player.json` (9 perms) | **PASS** — 0 `fs:*`, 0 `shell:*`, 0 wildcards |
| **Strict CSP** | Inspected `tauri.conf.json`: `media-src 'none'`, `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'none'` | **PASS** — guarantees 0 HTML5 `<audio>` bypass |
| **Profile Isolation Guard** | Launched `not-2-m03-native.exe --smoke --data-dir="%APPDATA%\Lossless Player"` | **PASS** — exited immediately with code **`91`** before touching DB |
| **Production DB Untouched** | SHA-256 of `%APPDATA%\Lossless Player\library.db` re-verified | **PASS** — `DEDD2B33B47588B57135AED932D2DAD3A68CF8DD7323182019B1000B9C26CC19` |
| **Path & Extension Validation** | `validate_audio_path`, `assert_path_isolated`, `selected_audio_paths` unit tests | **PASS** — traversal, dirs-as-files, and non-audio extensions rejected |
| **Feature Freeze Enforcement** | `feature_assert_not_frozen` unit tests (`wan`, `google-drive`, `recap`) | **PASS** — returns `FEATURE_FROZEN` |
| **Resource & Process Hygiene** | `RunEvent::Exit` engine shutdown, hidden-window telemetry pause, 0 residual procs | **PASS** — `residualAfterExit = 0` |
