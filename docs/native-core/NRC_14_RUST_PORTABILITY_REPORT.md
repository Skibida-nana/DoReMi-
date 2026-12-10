# NRC-14 Rust portability report

**Finding.** The Tauri experiment can consume the production decoder, DSP plan builder and resource policy as ordinary Rust dependencies. WASAPI is the outstanding runtime boundary. The current checkout has no public Rust output API or Rust-linkable Windows library. Audible Tauri playback, Pure Audio and hardware bit-perfect output remain unverified. The audio and resources entries in the [runtime contract](RFE_RUNTIME_CONTRACT.md) describe a broader target than the implementation audited here.

## Classification

| Classification | Source and responsibility | Tauri disposition |
| --- | --- | --- |
| Portable Rust | [not-core](../../native/crates/not-core/src/lib.rs) defines protocol version, checksum and payload bounds. [resource.rs](../../native/crates/not-core/src/resource.rs) implements budget accounting, pressure hysteresis and ADPO decisions from supplied observations. The manifest has no dependencies. | Direct path dependency. The experiment uses the payload bound and default conservative resource mode. The window supplies actual visibility and minimization. Battery status is unknown. No memory sampler or continuous ADPO observation loop is wired. |
| Portable Rust | [not-audio](../../native/crates/not-audio/src/lib.rs) exposes PCM formats, bounded ring, adaptive buffering and the Symphonia local decoder for FLAC, MP4/ALAC and WAV/PCM. [dsp.rs](../../native/crates/not-audio/src/dsp.rs) builds and processes EQ, preamp, headroom, gain and fade plans. ACRA analysis/conversion and decoder source-evaluation tests also live here. | Direct path dependency. Opening a fixture decodes real PCM. Seek uses a decoder token. DSP settings build a plan at the decoded sample rate. The experiment stages the plan. Rendering PCM through a device, visualization, ACRA commands and network ingestion are outside the implemented path. |
| Windows native | [endpoint.rs](../../native/crates/not-windows/src/audio/endpoint.rs) owns COM apartments, MMDevice selection and endpoint notifications. [output.rs](../../native/crates/not-windows/src/audio/output.rs) owns event-driven shared/exclusive WASAPI, device negotiation, render thread, MMCSS, clocks and buffer draining. | OS-specific implementation can serve either Windows host after extraction. Its private `audio::output::Output` accepts an internal `RenderSource` tied to the addon render DSP. A driver startup timeout calls `std::process::abort()`, relying on the Electron utility-process boundary. |
| NAPI-RS runtime adapter | [lib.rs](../../native/crates/not-windows/src/lib.rs) registers JS version/capabilities/ping, accepts a borrowed JS `BufferSlice` for checksum, maps errors to N-API status and catches the deliberate test panic. [build.rs](../../native/crates/not-windows/build.rs) calls `napi_build::setup()`. Windows-only private modules expose `AudioTrack`, `AudioDevices`, DSP DTOs, resource policy wrappers and JS telemetry via N-API. | The [manifest](../../native/crates/not-windows/Cargo.toml) emits only `cdylib`. Cargo cannot import it with `use not_windows`. Adding an `rlib` artifact alone would still leave private modules, addon types and process-abort behavior. The PoC declares the requested path dependency as optional and leaves it disabled. |

A future output port needs a Rust-facing device/session interface with ordinary Rust errors and DTOs. The N-API adapter and Tauri backend could then call that interface. Driver activation still needs process isolation or a revised timeout and teardown design before it runs in the Tauri application process.

## Backend and frontend contract

The [standalone Cargo workspace](../../qa/experiments/nrc14-tauri/src-tauri/Cargo.toml) has one member and uses the native crates by path. The Windows window uses the experimental identifier, a decorated opaque 1280 × 800 surface and the shared frontend distribution. The main-window capability grants only `core:default`.

| Commands | Behavior |
| --- | --- |
| `app_get_info`, `adpo_get_state` | Return the runtime info and visibility DTOs from the shared API. The SQLite path is `:memory:`. |
| `library_get_summary`, `library_query_page`, `library_query_ids` | A private SQLite connection seeds 1,000 available track aliases by default. Set `NRC14_FIXTURE_ROWS=50000` before launch for the large corpus (valid range 1–50,000). Queries share filters and stable ID ordering on ties. Pages cap at 500. IDs omit row payloads. The fixture stamps user version 10 and implements the query projection only. It has no production migrations, roots or scanner. |
| `preferences_get`, `preferences_update` | Read or atomically replace JSON in the identifier's app-local data directory. Updates merge supplied top-level fields under a file lock. Settings support appearance, accent and background metadata. Media imports are outside the backend. |
| `native_audio_open_track`, `native_audio_get_snapshot` | Pass `{input: {trackId, generation?}}` to open a catalog ID such as `fixture-00001`. Each ID maps to the same deterministic two-second 44.1 kHz mono 16-bit WAV in a temporary file. The renderer supplies no path. Snapshots return generation, status, positionSeconds and durationSeconds. |
| `native_audio_play`, `native_audio_pause`, `native_audio_seek`, `native_audio_stop` | Play on an open track returns `{ok:false, code:"DISABLED"}`. Pause updates transport state, seek moves the actual decoder (`positionMs` on the shim, seconds in the response), and stop drops it. Explicit generations reject stale requests. The generation-less single-window shim targets the current track. |
| `native_audio_set_dsp` | Accepts the shared NALI settings under `dsp`. Checks revision, filter parameters, gain, fades and generation. Returns target gain and plan bypass status. Output hardware and rendered DSP behavior cannot be inferred from these values. |
| `ipc_ping` | Echoes the string `payload` up to the shared 4 MiB byte bound. The caller measures round-trip latency. |

## Verification

| Check | Observed result |
| --- | --- |
| Rust 1.100.1 formatting and Cargo metadata | Formatting passed. Offline metadata with `--no-deps` identified the experiment as the workspace root and sole member. |
| Decoder probe | A temporary standalone Rust 1.100.1 binary compiled the experiment's fixture writer/opener against the actual `not-audio` crate offline. It reported 88,200 frames at 44,100 Hz, sought to frame 44,100, decoded nonzero PCM and stopped. |
| SQLite probe | Node SQLite executed the fixture SQL at 50,000 rows. Count and summed duration matched. A 500-row filtered page matched the corresponding ordered ID slice and the missing filter returned zero rows. This did not exercise rusqlite or IPC. |
| Configuration and command registration | Static checks matched all 15 unique shim invokes to the Rust handler list and verified the identifier, Unicode title, capability list and frontend entry point. |
| `cargo +1.100.1 check` and `cargo +1.100.1 test` | Both stopped during dependency resolution. The environment could not connect to `index.crates.io:443`. An offline retry found no cached `rusqlite`. Compilation, integrated tests, WebView launch and playback benchmarks are pending. No experiment lockfile was resolved. |
| Native workspace isolation | The SHA-256 of `native/Cargo.lock` before and after implementation was `DE3A7E1A0D0EBC1DC2DD2209E3F666B09A93B2C4761E9B4BBED84CBB48AABECA`. |
