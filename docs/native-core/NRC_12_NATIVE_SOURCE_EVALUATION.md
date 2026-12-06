# NRC-12 native source evaluation

**Decision. Keep Option C for LAN and Remote playback.** A bounded, seekable source can feed the native decoder correctly. Layout and read-ahead materially affect the amount of data it requests. This experiment establishes feasibility. It provides no end-to-end latency, power, or stability advantage that warrants moving playback onto a new IPC path.

## Experiment

The [instrumented unit test](../../native/crates/not-audio/src/decoder/source_eval.rs) enters the same private constructor as the production file reader in [decoder.rs](../../native/crates/not-audio/src/decoder.rs). LocalDecoder wraps the source in a 65,536-byte MediaSourceStream, probes with an empty hint and default format options, selects the default track, and creates the codec. Opening ends at Ready. next_pcm pulls and decodes packets until a nonempty PCM slice is available. An accurate timestamp seek resets the codec and discards leading frames up to the requested sample. Seeks inside Symphonia's buffer need not reach the underlying source.

The test uses the four-second stereo NRC-03 fixtures. It inserts a FLAC PICTURE containing a 307,254-byte BMP, and relocates the original trailing MP4 movie box ahead of the media box while adjusting every entry in the fixture track's stco table. Each of the ten runs starts cold, decodes one packet, seeks to three seconds, then back to one second. Each returned slice matches the corresponding samples of the reference WAV byte for byte.

The synthetic origin resides in memory. The simulated client retains one aligned 262,144-byte block, clipped at EOF. Each miss supplies one block, including repeated blocks after eviction. Source seeks only move the cursor. The production Main cache can retain multiple validated ranges and its entries need not be aligned. A fill here models one authorized supply operation. Actual HTTP exchanges, validation requests, IPC copies, wait times and concurrent cancellations require a connected benchmark.

## Bytes through first PCM

Counts include both open and the first successful next_pcm. Read bytes include rereads. Fill bytes include all delivered block data. Source seeks are counted at the MediaSource boundary.

| Layout | Bits / kHz | Reads | Read bytes | Seeks | Fills | Fill bytes |
|---|---|---:|---:|---:|---:|---:|
| WAV | 16 / 44.1 | 3 | 7,168 | 0 | 1 | 262,144 |
| WAV | 24 / 96 | 3 | 7,168 | 0 | 1 | 262,144 |
| FLAC | 16 / 44.1 | 4 | 15,360 | 0 | 1 | 262,144 |
| FLAC | 24 / 96 | 5 | 31,744 | 0 | 1 | 262,144 |
| FLAC with PICTURE | 16 / 44.1 | 15 | 327,680 | 0 | 2 | 524,288 |
| FLAC with PICTURE | 24 / 96 | 16 | 360,448 | 0 | 2 | 524,288 |
| ALAC front moov | 16 / 44.1 | 14 | 84,992 | 3 | 4 | 807,007 |
| ALAC tail moov | 16 / 44.1 | 14 | 83,914 | 3 | 4 | 807,007 |
| ALAC front moov | 24 / 96 | 15 | 101,376 | 3 | 3 | 640,661 |
| ALAC tail moov | 24 / 96 | 15 | 100,498 | 3 | 3 | 640,661 |

- **WAV.** RIFF, fmt and data headers begin at offsets 0, 12 and 36. PCM begins at 44. A 1,024-byte read covers the headers. Both time seeks reposition once, followed by three reads totaling 7,168 bytes per seek.
- **FLAC.** The plain fixtures place the first audio frame at 108. The PICTURE begins there in the modified fixtures and moves the first frame to 307,407. Both artwork cases read 327,680 bytes sequentially during open, crossing into audio. At 16 bits that buffer already holds the first decodable packet. At 24 bits the decoder reads another 32,768 bytes. For both layouts the 3 s / 1 s operations cause 6 / 5 source seeks at 16 bits and 7 / 7 at 24 bits. At 24 bits each operation fills four blocks (1 MiB), including one revisit.
- **ALAC.** All inputs begin with ftyp. For the front layouts moov begins at 64 and mdat at 1,034 or 1,234. For tail layouts mdat begins at 64 and moov at 543,893 or 1,950,211. Symphonia 0.5.5's seekable ISO MP4 reader scans top-level boxes and returns to the first media box. For 24-bit front moov the physical seek destinations during open are 0, 1,885,845 and 0. Tail moov gives 0, 1,884,675 and 0. At 16 bits the end scan straddles a block boundary. Each user seek takes one source seek and one fill for either layout. Decoding through the target takes four reads (15,360 bytes) at 16 bits or five (31,744 bytes) at 24 bits.

The [raw trace](../../qa/logs/isde/native-source-eval.json) records each fixture hash, box or frame offsets, PCM bytes and ordered events per phase. For each read it records offset, requested length and returned length. For each seek it gives the old and new absolute positions and origin. Fill events precede completion of the read that needed them.

## Alternatives and decision gate

| Option | Finding | Decision |
|---|---|---|
| A. Main supplies bounded original bytes to Rust | All ten fixtures decode and seek correctly. Batching can amortize small reads, while artwork, distant probes and revisits increase supply volume. A real bridge adds copying, waiting and cancellation across processes. | Keep the test model. Consider a connected prototype only for an identified playback need. |
| B. Rust connects directly over HTTPS | A separate client would have to coordinate pairing, credentials, pinned host identity, address policy, certificate rotation, reconnects, revocation and cache validation with Main. Avoiding a byte transfer across IPC does not establish a performance gain. | Keep network authority in Main. |
| C. Existing Engine | The existing lossless-media remote route, RemotePlaybackBuffer, remote ALAC handling and Chromium playback already share Main's authorization path. These measurements supply no comparative reason to switch. | Retain as the shipping route and comparison baseline. |

To revisit A, compare A and C with identical files, seek sequences and cold/warm cache states on LAN and Remote. Measure time to first PCM and audible playback, seek-to-audio p50/p95, underruns, authenticated HEAD/GET counts, network and IPC bytes, CPU and peak memory. Exercise seek supersession, pause/stop, disconnection, authorization loss and revision change. Advancement requires a repeatable benefit on the target laptop with PCM parity and stable playback. Hardware output fidelity and real-network performance remain unmeasured here.

## Reproduction

Prepare the four-second fixtures using the commands in the [NRC-03 checkpoint](NRC_03_BACKEND_CHECKPOINT.md). From native/ run the following PowerShell commands. NRC03_FIXTURES can override target/nrc03-fixtures.

```powershell
New-Item -ItemType Directory -Force ../qa/logs/isde | Out-Null
$env:ISDE_EVAL_JSON = Join-Path (Resolve-Path ../qa/logs/isde) native-source-eval.json
cargo +1.100.1 test --offline --locked -p not-audio --lib source_access_matrix -- --ignored
Remove-Item Env:ISDE_EVAL_JSON
cargo +1.100.1 fmt --check
cargo +1.100.1 clippy --offline --locked --all-targets -- -D warnings
cargo +1.100.1 test --offline --locked -- --include-ignored
```

Verification on this checkout passed formatting, all-target Clippy and all 32 workspace tests, including the fixture-dependent tests.
