# NALI backend checkpoint

## NRC-08 native DSP

The DSP v1 contract is `CONTRACT_READY`. The existing native audio request channel carries `setDsp`, `queryDsp` and `queryVisualization`. The shared request/result types and Main worker, controller and IPC handler carry the same generation. Settings and revisions are scoped to the loaded track.

The portable Rust path implements the 10-band graphic and 8-band parametric RBJ EQ, preamp, estimated AutoHeadroom, track/album ReplayGain, mute and linear volume. Fades use the decoded frame position at the start and end of a track. Live updates crossfade for 20 ms between stable filter banks, with at most one pending plan. The WASAPI render path reads fixed-size atomic snapshots and processes in place. A separate bounded meter snapshot lets the utility process compute the spectrum on demand. Pure Audio passes the original-format PCM directly to the exclusive endpoint, with no DSP processor or meter attached. The signal path distinguishes the configured scalar target from the effective DSP bypass and keeps `HARDWARE_OUTPUT_NOT_VERIFIED`.

- Rust 1.100.1 x64 MSVC passed formatting, offline locked Clippy with warnings denied and **22 tests**. Six new DSP tests cover filter response and headroom, stability at extreme settings, frame-based fades and smoothing, byte preservation for all five PCM encodings, zero allocations on the measured render path and coherent publication under contention.
- TypeScript lint passed. **14 targeted Node tests passed**, including a freshly built Windows addon and bundled audio worker using a Node IPC harness. Host WASAPI Shared and exact Exclusive both opened. The DSP test verified post-DSP meters, mute while playing, Pure Audio unity, stale requests and settings reset on load. The IRO regression recorded zero underruns in its active buffer sample.
- The renderer and packaged integration remain joint workstream acceptance gates. The host check establishes WASAPI endpoint behavior. DAC output fidelity and sustained playback on the target laptop remain physical UAT items.

## NRC-09 parser evaluation

Symphonia 0.5.5 used the workspace's locked features and `music-metadata` used the existing production dependency. Each parser reopened each fixture 250 times after one untimed parse. The probe process was a release Rust build. Timings exclude process launch, fixture generation, SQLite and directory scanning. The corpus reuses synthetic NRC-03 audio with Vietnamese title, artist and album, four ReplayGain values and the same small embedded PNG verified by SHA-256. WAV contains an ID3v2.4 chunk, MP3 contains ID3v2.4 and 80 synthetic MPEG frames, FLAC contains Vorbis comments and a PICTURE block, and ALAC carries iTunes metadata atoms in MP4. These warm-cache figures describe repeated fixture reads on this host.

| Fixture | `music-metadata` reads/s | Symphonia reads/s | Observed parity |
| --- | ---: | ---: | --- |
| FLAC 24-bit / 96 kHz | 2,071 | 32,055 | Full fixture parity across Unicode tags, ReplayGain, artwork hash, duration, rate and bit depth. |
| ALAC 24-bit / 96 kHz | 389 | 19,975 | Tags, artwork and 4.010656 s duration matched. Symphonia returned rate 0, missing bit depth and no mapped ReplayGain. Raw `music-metadata` also misread the rate as 3.0464 Hz. The existing ALAC cookie override reported 96 kHz / 24-bit at 358 reads/s through `readTrackMetadata` with covers skipped. |
| WAV PCM 16-bit / 44.1 kHz | 1,724 | 37,676 | Duration and format fields matched. Symphonia skipped the RIFF ID3 chunk and omitted its tags, ReplayGain and artwork. |
| MP3 with ID3v2.4 | 285 | 33,388 | Standalone Symphonia ID3 parsing matched tags, ReplayGain and artwork. The offline lock lacks the MPEG demuxer. The Rust run therefore omitted sample rate and duration. MP3 has no source PCM bit depth. |
| Truncated standalone ID3 | 3,459 | 31,142 | Both rejected the input. |
| WAV with truncated ID3 | 2,474 | 37,801 | `music-metadata` rejected the parse. Symphonia returned PCM format fields with no tags. |

Retain `music-metadata` and SQLite for the production library. The full-parity FLAC fixture showed **15.5×** parser throughput for Symphonia. The other rates reflect different amounts of work, and this run provides no whole-library speedup estimate. The existing ALAC format correction and broader tag coverage remain important for ingestion.

Reproduce the parser comparison from the repo root on Windows with the synthetic NRC-03 playback fixtures under `native/target/nrc03-fixtures` or with `NRC03_FIXTURES` set to their location.

```powershell
cargo +1.100.1 build --offline --locked --release --manifest-path native/Cargo.toml -p not-audio --example metadata_bench
$env:NALI_METADATA_BENCH = (Resolve-Path native/target/release/examples/metadata_bench.exe).Path
node scripts/run-tests-node.mjs tests/nrc09-metadata-parity.test.ts
```
