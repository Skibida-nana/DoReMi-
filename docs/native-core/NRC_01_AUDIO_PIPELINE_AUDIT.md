# NRC-01 · Audio pipeline và fidelity

| Nguồn | Main / transport | Decode và PCM |
|---|---|---|
| Local WAV, MP3, AAC/M4A AAC, OGG/Opus | Truy vấn track theo ID, range file từ disk bằng stream, `200`/ `206`. | Chromium decode; WAV fixture chứa PCM nguyên 16/24 bit, MP3/AAC/Opus có codec nguồn lossy. Các extension ngoài nhóm FLAC/WAV/MP3 là best effort theo codec/container. |
| Local FLAC | Clean passthrough, sanitizer có thể thay header metadata, giữ audio frames trực tiếp từ disk. | Chromium decode. PCM parity sanitizer đã được kiểm bằng FFmpeg decode fixture. |
| Local ALAC M4A | Probe MP4, parse index, WASM decode cửa sổ và phục vụ virtual WAV seekable. | Integer PCM theo bit depth nguồn, layout interleaved WAV. Allocation ở index, window/container và PCM output. |
| LAN / Remote HTTPS | Host range từ file gốc, LAN pin SPKI và Remote HTTPS xác thực endpoint; Client giữ revision và range, cache direct original theo điều kiện. FLAC normalization hoặc ALAC virtual WAV ở Client khi cần. | Chromium decode cho native format, client WASM cho ALAC. ALAC có probe/index, synthetic window và copy tách WASM output khỏi heap. |

[Protocol](../../src/main/services/audio-protocol.ts) · [Stream handler](../../src/main/services/audio-stream-handler.ts) · [FLAC sanitizer](../../src/main/services/flac-stream-sanitizer.ts) · [ALAC local](../../src/main/services/alac-decoder.ts) · [ALAC remote](../../src/main/services/connect/remote-alac-decoder.ts) · [Host stream](../../src/main/services/connect/audio-streaming-service.ts) · [Client](../../src/main/services/connect/connect-client.ts) · [Format contract](../../src/shared/contracts/media-protocol.ts)

- Clock phiên phát tại media element trong Renderer. `currentTime` drive vị trí và seek, Web Audio clock drive gain ramps, queue chọn bài theo intent/ended. Chromium có thể phát Range mới khi seek. Phase 6.6.7 ghi T0–T12, trong đó T11 là media `playing`, T12 là media clock tiến. Latency từ thao tác đến T12 là software proxy. [Engine](../../src/renderer/src/player/audio-engine.ts) · [Queue](../../src/renderer/src/player/playback-queue.ts)
- PCM integer ở WAV ingress hoặc ALAC virtual WAV, được Chromium xử lý float trong Web Audio. Media input có thể resample về `AudioContext.sampleRate`; shared endpoint còn có format/mix policy của Windows. I/O stream boundaries, decode windows, cache/network chunks và Chromium native queue là ownership/copy boundaries. Độ phủ của JS heap kết thúc tại API browser. [DSP](../../src/renderer/src/player/audio-dsp.ts) · [Web Audio spec](https://webaudio.github.io/web-audio-api/) · [Windows device formats](https://learn.microsoft.com/en-us/windows/win32/coreaudio/device-formats)
- Graph lazy gồm source → ReplayGain → preamp → bypass/graphic/parametric → fade → volume → mute → analyser tùy trạng thái → destination. EQ off chọn unity bypass và đặt gain hai EQ branch về 0. Các nhánh filter đã được cấp phát khi graph khởi tạo. CPU cost ở chế độ bypass cần profile. ReplayGain là tầng độc lập phụ thuộc setting/metadata; fade, volume hoặc mute có thể thay gain. [Graph](../../src/renderer/src/player/audio-dsp.ts) · [Audit tests](../../tests/audio-fidelity-audit.test.ts)

| Tuyên bố | Giới hạn bằng chứng |
|---|---|
| Original-byte transport | WAV Range reassembly và HTTPS fixture có SHA-256 parity. FLAC sanitized thay metadata khi cần. ALAC virtual WAV chứa decoded PCM. |
| Lossless decode và PCM bit-exact | Fixture ALAC 16/44.1, 24/48, 24/96; FLAC PCM parity 16/44.1 và 24/96; bộ codec/source khác theo test tương ứng. |
| DSP unity gain | Đã test bằng graph/parameter harness với gain unity và áp ReplayGain một lần. |
| Hardware bit-perfect | `BIT_PERFECT_NOT_VERIFIED`. Cần xác nhận endpoint format, tắt mọi gain/EQ/SRC, capture hoặc DAC verification và continuity trên thiết bị thật. |

[Audit v1.0.0](../audio/NOT_AUDIO_FIDELITY_REPORT.md) · [Remote HTTPS E2E](../../tests/phase63-remote-playback-e2e.test.ts)

Giữ đường Web Audio làm fallback. NRC-03 có thể đo ALAC Rust đối chiếu WASM bằng cùng fixture PCM/cold/seek. NRC-04 thử WASAPI Shared trước để xác nhận device lifecycle, sau đó Exclusive opt-in theo hỗ trợ exact endpoint format. [Nghiên cứu Windows](NRC_01_RUST_TECHNOLOGY_RESEARCH.md)
