# NỐT 2.0 — M03 Codec Compatibility Matrix (`NOT_2_0_M03_CODEC_COMPATIBILITY_MATRIX.md`)

- **Checkpoint:** `M03-R02` (`native/crates/not-audio/tests/m03_codec_matrix.rs`)
- **Fixtures:** `qa/fixtures/not-2.0-m02-audio/` (5 canonical lossless) + `qa/fixtures/not-2.0-m03-codecs/` (18 valid + 5 negative synthetic fixtures)
- **Runtime FFmpeg Dependency:** **ZERO** (FFmpeg was used offline only to synthesize test fixtures).

## 1. Protected Codec Matrix

| Codec | Implementation | Container / Variants Verified | Bit Depths / Rates | Result |
|---|---|---|---|---|
| **FLAC** | Symphonia `0.5` (`flac`) | `.flac` Stereo & Mono | 16/44.1, 16/48, 24/96, 24/192 | **PASS** (PCM SHA-256 bit-exact) |
| **ALAC** | Symphonia `0.5` (`alac`, `isomp4`) + `normalize_alac_magic_cookie` | `.m4a` Stereo | 16/44.1, 24/96 | **PASS** (PCM SHA-256 bit-exact) |
| **WAV PCM** | Symphonia `0.5` (`wav`, `pcm`, `adpcm`) | `.wav` Stereo & Mono | 16/44.1, 24/48, 32-bit float | **PASS** (PCM SHA-256 bit-exact) |
| **MP3** | Symphonia `0.5` (`mp3`, `mpa`) + `OffsetCountedFile` ID3v2 skip | `.mp3` CBR 320, VBR V0, Mono, malformed ID3v2 | 44.1 / 48 kHz | **PASS** |
| **AAC** | Symphonia `0.5` (`aac`, `isomp4`) + first-packet format priming | `.m4a` LC, raw ADTS `.aac`, misnamed `.flac` | 44.1 / 48 kHz | **PASS** |
| **OGG Vorbis** | Symphonia `0.5` (`ogg`, `vorbis`) | `.ogg` VBR | 44.1 / 48 kHz | **PASS** |
| **Opus** | `rusty-opus 1.2.3` (`BSD-3-Clause`) via `SymphoniaOpusDecoder` | `.opus` (Ogg) & `.webm` (Matroska), multistream/pre-skip | 48 kHz | **PASS** |

## 2. Negative & Resilience Cases
- Missing file, 0-byte empty file, corrupt header, midstream truncation, unsupported codec, and misleading extension (`.flac`-named AAC) all fail closed with typed `DecodeError` or probe accurately without panics or crashes.
- **Out-of-Scope Formats:** DSD, SACD ISO, and unapproved codecs remain excluded per M03 scope lock.
