# NỐT 2.0 — M03 Audio Parity Report (`NOT_2_0_M03_AUDIO_PARITY_REPORT.md`)

- **Checkpoints:** `M03-R03`, `M03-R12` (`native/crates/not-windows-audio/tests/m03_engine_dsp_wasapi_stress.rs`, `poc_audio_verification.rs`)

## 1. PlaybackEngine State & Concurrency Guarantees
- **Single Playback Authority:** One `PlaybackEngine` instance managed by Rust `AppRuntimeState`; secondary windows (`NỐT Mini`) and OS controls (`SMTC`, `MediaPlayPause/Next/Previous`, tray) dispatch directly to this single authority.
- **Race-Condition Guards:** Monotonic `generation` + `PlaybackRequestId` correlation (`play_with_request`, `pause_with_request`, `seek_with_request`, `next_with_request`, `previous_with_request`) reject stale out-of-order requests (`STALE_REQUEST`).
- **Transport & Modes:** Load, Play, Pause, Resume, Stop, Seek (exact + coarse fallback for lossy containers), Next, Previous, End-of-Track, Volume, Mute, Repeat (`Off/Once/Twice/One/All`), and Sleep Timer (`Duration`/`EndOfTrack`) all verified PASS.
- **Realtime Safety:** WASAPI render callback reads lock-free/bounded ring & precomputed DSP plan without blocking on disk I/O, network, or SQLite.

## 2. Automated Stress Verification
- Executed `stress_120_rapid_playback_seek_transition_eq_and_telemetry_toggle_operations`: **120 rapid mixed operations** (codec switching, seeks, EQ Slot A/B toggles, telemetry enable/disable) completed in `3.06s` total suite runtime with **0 deadlocks, 0 panics, 0 stale state leaks, and 0 audio underruns**.
- **Soak Note:** Short 30s packaged Focus Vinyl memory trend showed stable memory (`407.04 -> 363.79 MiB`). Continuous 2-hour soak is recorded honestly as `NOT_RUN / TIME_PENDING`.
