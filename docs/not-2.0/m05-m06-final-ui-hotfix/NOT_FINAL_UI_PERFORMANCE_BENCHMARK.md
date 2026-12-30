# NỐT 2.0 — Final Cross-Platform Performance Benchmark

## 1. Windows Packaged Runtime (`not-2-m05-m06-final-ui-hotfix.exe`)
Measured via [`capture-windows-final-qa.mjs`](file:///g:/Source%20code%20DoReMi/scripts/final-ui-hotfix/capture-windows-final-qa.mjs) (`win-perf.json`, 7-process WebView2 + Tauri tree):

| Metric | Measured Value | Scope / Conditions |
| :--- | :--- | :--- |
| **Cold Start (to Library Ready)** | `2649 ms` | Temp `--data-dir` + `--migrate-m00`, 500 tracks |
| **Warm Start (to Library Ready)** | `2457 ms` | Subsequent launch on migrated `--data-dir` |
| **MiniBar Playback Tree RAM** | `525.57 MB` WS / `386.67 MB` Private (`13.44 MB` main) | `01-minibar-library-dark-1440x900`, CPU `8.375 s` |
| **Now Playing Playback Tree RAM** | `545.07 MB` WS / `475.20 MB` Private (`13.22 MB` main) | `04-now-playing-standard-dark`, CPU `9.359 s` |
| **Audio Lab Active Tree RAM** | `523.07 MB` WS / `430.69 MB` Private (`14.42 MB` main) | `08-audio-lab-dark`, CPU `7.063 s` |

## 2. Android Emulator Runtime (`NOT_Phone_QA` / `emulator-5554`)
Measured via [`capture-android-emulator-qa.mjs`](file:///g:/Source%20code%20DoReMi/scripts/final-ui-hotfix/capture-android-emulator-qa.mjs) (`task-1766`):

| Metric | Measured Value | Scope / Conditions |
| :--- | :--- | :--- |
| **Total PSS (`dumpsys meminfo`)** | `133,454 KB` (`~130.3 MB`) | Active playback + WebView + Media3 + Audio Lab visited |
| **Library Scan** | `52 tracks` indexed | `/sdcard/Music` MediaStore scan |
| **Waveform Extraction (`Dynamic_24bit_96k`)** | `ok: true`, `360` bins | Native `NotRustBridge.analyzeAudioFile` + disk cache |
| **Fatal Crashes (`AndroidRuntime:E`)** | `NONE` | Full end-to-end automated flow |

## 3. Physical Device Benchmark
- **Honor X9e Pro:** `NOT_RUN` (`OWNER PHYSICAL UAT REQUIRED`; no physical device attached via ADB).
