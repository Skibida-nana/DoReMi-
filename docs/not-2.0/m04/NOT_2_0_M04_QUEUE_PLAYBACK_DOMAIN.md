# NỐT 2.0 — M04 Queue & Playback Domain

**Modules:** `native/crates/not-storage/src/queue.rs`, `tauri-m04/src-tauri/src/m04.rs`

## 1. Single Authority Separation
- **Queue Authority (`QueueAuthority` in Rust):** Owns track order, `track_id`/`source_id` identity, `PlayNext` LIFO insertion, Fisher–Yates shuffle, Repeat (`Off`, `Once`, `Twice`, `One`, `All`), Search multi-track continuation, and `generation` / `request_id` guards.
- **Audio Engine (`PlaybackEngine`):** Executes decoding, DSP/EQ, WASAPI output, and telemetry.
- **Frontend (`App.tsx`, `tauri-lossless-api.ts`):** Sends typed intents and renders Rust-emitted state; maintains NO independent conflicting queue authority.

## 2. Transport Integration
- `TrackEnded`, Windows SMTC Next/Previous, Global Media Keys, `NỐT Mini`, and Standard Queue UI all dispatch through the single `QueueAuthority -> PlaybackEngine` pipeline.
- Local tracks resolve physical file paths at playback time; remote Host entries preserve source identity for M05 endpoint resolution.
