# NALI native DSP contract v1

The [shared schema](../../src/shared/types/nali-dsp.ts) extends the experimental [NRC-03/04 transport](NRC_03_04_NATIVE_AUDIO_CONTRACT.md). Use the existing `native-audio:request` channel and response envelope.

The experimental addon advertises `queryCapabilities().dsp === 'implemented'`. Treat absent or `unsupported` DSP capability as unavailable. The existing typed preload method accepts these commands through `NativeAudioRequest<C>`.

| Command | Request fields beyond `version: 1` and `command` | Result |
| --- | --- | --- |
| `setDsp` | `generation`, `payload: NaliDspSettings` | `NaliDspState` |
| `queryDsp` | `generation` | `NaliDspState` |
| `queryVisualization` | `generation` | `VisualizationFrame` or `null` |

Apply the complete settings document after `load` and before `play` when possible. Project `AudioLabSettings.slots[activeSlot]` into `audioLab.slot`. Start revisions at 1 and increase them within the track generation. Revision 0 denotes the default unity path. Commands require the active generation. A retired generation or a duplicate/older revision returns `STALE_GENERATION`. Settings survive pause, resume and seek within that generation. Each new track resets settings and revision. Invalid shapes, unsupported filter names and non-finite or out-of-range controls return `INVALID_REQUEST` without partially applying a document.

Graphic EQ has ten bands at 31–16,000 Hz with outer shelves and Q 1.41 peaks. Parametric EQ has eight configurable bands. Gains and preamp are within −12 to +12 dB, frequencies within 20–20,000 Hz and Q within 0.1–18. Frequencies are capped at 48% of the actual source rate. AutoHeadroom estimates positive EQ boost using the same reference response as Audio Lab. ReplayGain uses the shared track/album fallback and clipping-prevention rules. Volume is linear in [0, 1]. Mute has priority over volume. Fade uses the configured 0.5/1/2/3 second duration at track boundaries, follows the source-frame timeline across seek and pause, and requires a known duration for fade-out. EQ and scalar changes are smoothed after playback starts.

`setPureAudio` retains its existing endpoint lifecycle and exact-exclusive requirement. Pure Audio bypasses all sample processing, scalar controls, fades and visualization. DSP writes may stage preferences while Pure Audio owns the stream. `queryDsp` and the signal path report the effective bypass policy and target scalar, excluding time-varying fade and EQ. Playback remains unverified at the physical output.

Visualization is opt-in via `spectrumEnabled`. It uses post-DSP app PCM and exposes only linear peak, RMS and 32 decimated magnitudes. The spectrum uses a Hann window over the most recent 256 mono frames, with output bin `i` centered at `(2 + 4*i) * sampleRateHz / 256`. Peak and RMS use all channels over roughly 100 ms. The latest frame replaces the previous frame and each restarted output begins a new sequence. Polling does not enqueue samples. Allow for `null` before the first frame and when paused, disabled, stopped, seeking or in Pure Audio. Consumers should discard responses from retired generations and poll at most ten times per second.
