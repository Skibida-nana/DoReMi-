# ADPO backend checkpoint

ADPO-CONTRACT-AND-CORE on feature/nrc-windows-native-core delivered the portable policy, contract, deterministic tests and ADPO-B05/B13 DSP benchmark. Existing IRO resource tests ran alongside the new policy tests.

## Verification

Commands ran from native/ with the pinned Rust 1.100.1 toolchain.

| Command | Result |
| --- | --- |
| `cargo +1.100.1 fmt --check` | Exit 0 |
| `cargo +1.100.1 clippy --offline --locked --all-targets -- -D warnings` | Exit 0 |
| `cargo +1.100.1 test --offline --locked -- --include-ignored` | 31 passed, 0 failed, 0 ignored, 0 filtered |
| `cargo +1.100.1 run --release --offline --locked -p not-audio --example dsp_bench` | Exit 0, four cases |

The 31 tests comprise 18 not-audio (1 adaptive, 4 decode, 9 DSP, 4 PCM), 10 not-core (3 contracts, 2 existing resource tests, 5 ADPO tests), and 3 not-windows. The ADPO tests inject timestamps and device readings for 4/8/16/32 GiB, low available RAM, unknown inputs, battery/saver and AC recovery, hidden/minimized playback and Host activity, pressure flapping and stale samples.

## ADPO-B05 / ADPO-B13 measurements

Single optimized run on Intel Core i5-14600K, x86_64-pc-windows-msvc, rustc 1.100.1 (20ddd0171). Each case processed 10,000 stereo Float32 blocks of 480 frames at 48,000 Hz, equivalent to 100 seconds of audio. The table reports wall-clock time around individual process calls. [Raw benchmark JSON](../../qa/logs/adpo/dsp-benchmark.json)

| Case | Total ns | p99 ns | Maximum ns | Calls over 10 ms |
| --- | ---: | ---: | ---: | ---: |
| pure_unity_bypass | 758700 | 100 | 2000 | 0 |
| graphic_10_band | 212482400 | 27800 | 157000 | 0 |
| parametric_8_band | 189023200 | 32700 | 374500 | 0 |
| eq_toggle_transition | 176598200 | 26200 | 222400 | 0 |

All four cases used the same deterministic stereo input and disabled metering. Each timed block started with fresh input and preserved processor history. The transition case alternated graphic EQ and unity every two blocks (960 frames per crossfade). Timings exclude input restoration, filter design and plan submission. The nearest-rank p99 is the 9,900th sorted observation. Timer overhead is included and is material for unity bypass.

These measurements cover an isolated processor on one desktop. Laptop power draw, whole-app CPU, endpoint scheduling, physical underruns, and end-to-end Host/visibility behavior require integration or physical measurements. The Windows capability provider and Electron/renderer application of policy remain separate integration work.

The repository ignores qa/logs/. The raw JSON is present in the working directory and needs separate inclusion when archiving evidence.
