# NỐT 2.0 — M04 Session Restore Report

**Module:** `native/crates/not-storage/src/session.rs`

## 1. Persisted Session State
- Current `track_id` & `source_id`
- Playback position (`ms`)
- Ordered queue items
- Shuffle & Repeat modes
- Audio output preference & EQ/DSP state

## 2. Restore & Safety Rules
- Atomic transaction save/restore prevents half-written sessions on unexpected process exit.
- Restores paused at saved position (NEVER unexpectedly auto-plays or blasts volume on startup).
- Gracefully marks missing local files or M05 remote tracks as unavailable without crashing startup.
- Position persistence is debounced/event-driven so it never blocks WASAPI callbacks or floods SQLite writes.
