# NRC-03/04 · Native audio protocol v1

The canonical renderer-facing schema is [native-audio.ts](../../src/shared/types/native-audio.ts). The utility process hosts the decoder and WASAPI output. The NRC-02 checksum bridge retains its separate protocol.

## Transport and ownership

- Invoke `IPC_CHANNELS.NATIVE_AUDIO_REQUEST` with one `NativeAudioRequest`. Subscribe to `IPC_CHANNELS.NATIVE_AUDIO_EVENT` for `NativeAudioEvent`. Replies use `{ok:true,result}` or `{ok:false,code}`. Payloads, errors and events contain no paths, PCM buffers or raw OS errors.
- Only the primary application frame may acquire playback ownership. Open and load accept a local library UUID as `trackId`. Main resolves it to a trusted local file. URL, UNC, remote/Connect sources and arbitrary renderer paths are excluded.
- `open` and `load` are aliases that prepare a track in a paused/ready state. Both require a new positive safe-integer `generation`, strictly increasing within the renderer session. `play`, `pause`, `resume`, `seek` and `stop` require that current generation. The renderer releases its existing playback engine before calling play.
- Seek keeps the public generation and retires queued PCM under an internal seek revision. The reply and `seekCompleted` carry the accepted position in seconds. Discard events from retired generations. Treat mutating commands as unsafe to retry after timeout. The process must exit or acknowledge release before another engine may take ownership.
- Output settings and queries carry no generation. Output settings can be changed while idle. An active stream must release its endpoint before settings change. Device selection uses enumerated endpoint IDs or `null` for the system default. `listOutputDevices` returns active render endpoints. `deviceChanged` provides the refreshed list, with a null generation.
- `ready`, `playing`, `paused`, `position`, `duration`, `ended`, `buffering` and `seekCompleted` carry full state snapshots. Position is anchored to frames consumed by the endpoint, with submitted-but-pending frames excluded. Duration may be null. Ended follows drain. `outputModeChanged` carries the effective signal path. `error` is session-scoped and `processFailure` carries the retired generation when one existed.
- Stable builds expose an unavailable capability result and reject operations with `DISABLED`. Experimental entry and explicit `--nrc04-native-audio` opt-in are required for the audio backend. A capability reports `planned`, `implemented`, `verified` or `unsupported` according to runtime build support and recorded evidence. Contract publication alone conveys no implementation or verification status.

## PCM and output policy

The decoder emits interleaved little-endian PCM with source sample rate and channel layout. Signed 16-bit, signed 24-bit packed or MSB-aligned in a 32-bit container, signed 32-bit and IEEE float32 carry their original sample values. No gain, resampling or dither is applied in the decoder. The device format is reported separately.

Shared is the default requested mode. Exclusive requires opt-in and an exact format accepted by the endpoint. With fallback policy `shared`, an exclusive negotiation failure may retry in shared mode and records the failure in `fallbackReason`. Policy `stop` returns the specific device/format error and releases output. Device loss stops the stream and requires explicit recovery. Automatic fallback never starts the existing engine.

Pure Audio uses unity digital gain and bypasses EQ, ReplayGain, fades and all app DSP. It requires exact exclusive output and disables shared fallback. Renderer DSP conflicts must be resolved before enabling it. Requests that violate the active policy return `PURE_AUDIO_CONFLICT`.

## Signal path evidence

Verification is a list of independently supported claims. `SOURCE_BYTES_VERIFIED` requires a trusted source hash comparison. `PCM_BIT_EXACT_VERIFIED` requires a reference PCM comparison for that source. `DSP_BYPASS_VERIFIED` reflects the active bypass path. `NATIVE_FORMAT_MATCH` requires matching rate, PCM representation and channel layout. `EXCLUSIVE_PATH_ACTIVE` requires an active exclusive stream. Report `HARDWARE_OUTPUT_NOT_VERIFIED` until independent physical measurement supports `HARDWARE_OUTPUT_VERIFIED`. Shared or incompatible output reports `BIT_PERFECT_UNAVAILABLE`. Use `UNKNOWN` when no observable path is available.
