# NRC-13 ACRA — Compact PoC Verification Guide (12 Checks)

**Experimental CLI:** `native/target/release/examples/acra_poc.exe`
**Scope:** Isolated offline Research PoC only (Production `D13` remains deferred; no sidebar/UI changes).

| # | Check | Command / Action | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Build & Rust Tests** | `cargo +1.100.1 test --manifest-path native/Cargo.toml --offline --locked -- --include-ignored` | `34/34` Rust tests PASS (`0` warnings on `clippy`) | `[ ]` |
| 2 | **WAV 16/44.1 → FLAC Parity** | `acra_poc.exe convert <in.wav> <out.flac>` | `pcmVerified: true`, clean exit `0` | `[ ]` |
| 3 | **FLAC → WAV Roundtrip** | `acra_poc.exe convert <out.flac> <back.wav>` | `pcmVerified: true`, identical PCM bytes | `[ ]` |
| 4 | **Unsupported Native Codec Honesty** | `acra_poc.exe convert <in.wav> <out.m4a>` | Clean `UNSUPPORTED_NATIVE_ENCODER` error (no fake encode) | `[ ]` |
| 5 | **Same-File / Overwrite Protection** | Run `convert` with existing output or input==output | Rejected cleanly without modifying source or destination | `[ ]` |
| 6 | **Offline Analyzer JSON** | `acra_poc.exe analyze <track.flac>` | Outputs `acra-analyzer-v1` JSON (Peak, True Peak, LUFS, Clipping, DC, Spectrum/Spectrogram bounds) | `[ ]` |
| 7 | **Malformed File Safety** | `acra_poc.exe analyze <corrupt.bin>` | Clean `Decode` error, zero panic | `[ ]` |
| 8 | **Native vs FFmpeg Benchmark** | `npx tsx scripts/nrc13/benchmark-acra-vs-ffmpeg.ts` | Generates `qa/logs/acra/native-vs-ffmpeg-benchmark.json` | `[ ]` |
| 9 | **IRO/ADPO Scheduler & Trust Boundary** | `node scripts/run-tests-node.mjs tests/nrc13-acra-integration.test.ts` | `2/2` PASS (speculative deferred on battery-saver; remote/traversal rejected) | `[ ]` |
| 10 | **Production UI / D13 Preserved** | Launch `NOT NRC-12 ISDE Experimental.exe` | No Converter/Analyzer in Sidebar; Audio Lab & Focus Vinyl unchanged | `[ ]` |
| 11 | **Concurrent Playback Protection** | Run `acra_poc.exe` while playing audio in NỐT | Playback continues smoothly without underrun or ownership conflict | `[ ]` |
| 12 | **Protected Artifacts Intact** | Verify SHA-256 of `release/v1.0.0/*` & `qa/packaged/nrc04..nrc12` | All 9 hashes unchanged | `[ ]` |
