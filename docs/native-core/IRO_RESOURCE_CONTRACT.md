# IRO resource contract v1

[Shared TypeScript schema](../../src/shared/types/iro-resource.ts)

The experimental utility process owns decoder, PCM, and endpoint lifecycles under the existing NRC-03/04 generation protocol. Main may submit a `ResourcePolicySample` through `updateNativeAudioResourcePolicy(sample)` and read the most recent `ResourceMetricsSnapshot` through `getNativeAudioResourceMetrics()`, both exported by `src/main/native/audio-ipc.ts`. These delegate to the active service. The worker publishes at most one snapshot per 500 ms. Main returns null before a snapshot exists or after utility exit. Renderer transport belongs to the application resource coordinator.

## Policy and budgets

Modes are `conservative`, `balanced`, `expanded`, and `pressure-recovery`. Pressure is `normal`, `elevated`, or `critical`. Rule evaluation uses monotonic time, consecutive samples, dwell time and recovery cooldown. Pressure samples expire after three seconds and unknown pressure selects conservative operation after debounce. Tier 0 is endpoint PCM, Tier 1 is required decoder staging and its 64 KiB source read cache, and tiers 2–4 are progressively more reclaimable work. The native budget covers those explicitly tracked capacities. Other decoder-library allocations and OS caching are outside that accounting. Native speculative read-ahead has a zero budget.

Each budget entry defines ordered byte limits `minBytes <= targetBytes <= maxBytes`. Allocation may be zero with no live owner. Pressure can reclaim idle scratch and reduce future PCM allocations. Active PCM stays protected while queued frames are consumed. Format and memory checks produce whole-frame capacities and watermarks. Capacity changes at safe allocation boundaries. Within an active ring, low and high watermarks provide refill hysteresis.

## Playback and telemetry

The buffer states are EMPTY, PRIMING, READY, PLAYING, LOW_WATERMARK, REBUFFERING, SEEKING, DRAINING, EOF, CANCELLED and ERROR. Pause keeps the public transport status paused. EOF follows endpoint drain. Each accepted seek retires the previous PCM revision without switching track generation. Main gives adjacent seeks an 8 ms coalescing window and preserves the order of other commands. A superseded queued seek returns `STALE_GENERATION` and emits no completion. A seek already executing in the native utility process can finish before the queued replacement runs.

Occupancy and limits are measured in PCM frames. Counters saturate and are scoped to the live track generation. `bytesRead` counts compressed/container bytes returned by the source reader, including probe and rereads. `bytesReused` counts initialized conversion bytes that used retained capacity. Seek cancellations count superseded work; stale rejections count attempts to use retired work. Snapshots carry no PCM, file paths or source identifiers.

Metrics use `{kind, value}`. `measured` means observed at the named owner, `estimated` means derived without direct observation, `configured` means a policy value, and `unknown` carries null. Policy mode is configured and owned vector capacity is measured. Snapshots do not establish process RSS, OS cache use, or physical output fidelity.
