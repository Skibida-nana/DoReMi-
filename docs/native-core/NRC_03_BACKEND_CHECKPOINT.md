# NRC-03 · Native decoder verification

**Status** · VERIFIED on Rust 1.100.1 for Windows x64, using the locked Symphonia 0.5.5 build with FLAC, ALAC, WAV, ISO MP4 and PCM features. The shared v1 contract was published before implementation. [Native audio contract](NRC_03_04_NATIVE_AUDIO_CONTRACT.md)

The decoder opens a seekable file, validates its codec and frame geometry, and supplies one interleaved PCM packet per pull. A seek resets the decoder, discards packet preroll before the target frame and advances the internal cancellation revision. Stop releases the input handle and PCM storage. Rust retains the source sample rate, channel mask and sample values, including packed 24-bit PCM, 24-in-32 WAV PCM, signed 32-bit WAV and float32 WAV. PCM queues and packet output are bounded. Container indexing still uses Symphonia's demuxer metadata.

| Gate | Evidence |
|---|---|
| Rustfmt and Clippy | Offline and locked, with warnings denied |
| Fixture PCM | SHA-256 parity for 3 WAV, 3 FLAC and 2 ALAC inputs |
| Seek and cancellation | Forward/backward/start byte comparisons for all eight inputs and stale-revision rejection |
| WAV edge formats | Exact sample bytes for 32-bit integer, 24-bit in 32-bit and float32 |
| Corruption | Truncated WAV, FLAC and M4A and a malformed WAV rejected |

## Decoder measurements

Each row measures 100 opens and full decodes of a four-second fixture in release mode. First-PCM timing starts before file open. The source files were generated locally and repeatedly read. Working set and CPU are sampled at 10 ms intervals.

| Fixture | First PCM p50 / p95 | Decode throughput | Max PCM packet | Observed peak working set | Observed CPU / wall |
|---|---:|---:|---:|---:|---:|
| ALAC 16-bit / 44.1 kHz | 0.306 / 0.390 ms | 109.29 MiB/s | 16 KiB | 4.83 MiB | 609 / 629 ms |
| ALAC 24-bit / 96 kHz | 0.355 / 0.585 ms | 142.88 MiB/s | 24 KiB | 4.84 MiB | 1,531 / 1,542 ms |

The Media Foundation M4A fixtures store their movie metadata after the encoded audio and pad the last packet with silence to 4,096 frames without declaring an edit list. The parity reference includes the encoded silent frames. The decoder uses the selected ALAC buffer's sample layout and reads container metadata and the first packet before returning PCM. These results describe local decoder throughput and warm first-PCM latency.

    node scripts/nrc01/generate-fixtures.mjs native/target/nrc03-fixtures 4
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/nrc01/transcode-fixtures.ps1 -Dir native/target/nrc03-fixtures
    node scripts/nrc03/hash-reference-pcm.mjs native/target/nrc03-fixtures
    Push-Location native
    cargo test --offline --locked --release -p not-audio --test decode -- --ignored --nocapture
    Pop-Location
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/nrc03/measure-decoder.ps1 -Fixture native/target/nrc03-fixtures/alac-24-96000.m4a
