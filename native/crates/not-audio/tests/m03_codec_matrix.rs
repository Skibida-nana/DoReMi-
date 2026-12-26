use std::{
    path::{Path, PathBuf},
    sync::atomic::AtomicBool,
};

use not_audio::{
    Codec, DecodeError, LocalDecoder, SampleEncoding, compute_waveform_peaks,
    compute_waveform_peaks_cancellable, decode_reference_pcm_sha256,
};

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../..")
        .canonicalize()
        .expect("repo root")
}

fn m02_fixtures_dir() -> PathBuf {
    repo_root().join("qa/fixtures/not-2.0-m02-audio")
}

fn m03_fixtures_dir() -> PathBuf {
    repo_root().join("qa/fixtures/not-2.0-m03-codecs")
}

#[test]
fn lossless_reference_hashes_and_extra_bit_depths_preserve_exact_pcm() {
    let m02 = m02_fixtures_dir();
    let canonical = [
        (
            "fixture-wav-16-44100.wav",
            "WAV_PCM",
            44_100,
            2,
            16,
            "75265CE3417FEF4FFC02830BF503C33B0AC8D82776E093BBA2F7A8D3000C9A58",
        ),
        (
            "fixture-flac-16-44100.flac",
            "FLAC",
            44_100,
            2,
            16,
            "75265CE3417FEF4FFC02830BF503C33B0AC8D82776E093BBA2F7A8D3000C9A58",
        ),
        (
            "fixture-alac-16-44100.m4a",
            "ALAC",
            44_100,
            2,
            16,
            "75265CE3417FEF4FFC02830BF503C33B0AC8D82776E093BBA2F7A8D3000C9A58",
        ),
        (
            "fixture-flac-24-96000.flac",
            "FLAC",
            96_000,
            2,
            24,
            "CB842FF40D0361AD3C283DF919347684FCDAACA361BA81294BA679C13DECD7FF",
        ),
        (
            "fixture-flac-24-192000.flac",
            "FLAC",
            192_000,
            2,
            24,
            "48F1BDA7F6798845A7DB27C5EF51D673344CD92B91530E95320CB9BD9AD805D4",
        ),
    ];

    for (file, expected_codec, rate, ch, bits, expected_sha) in canonical {
        let rep = decode_reference_pcm_sha256(&m02.join(file)).expect(file);
        assert_eq!(rep.codec, expected_codec);
        assert!(rep.is_lossless);
        assert_eq!(rep.sample_rate_hz, rate);
        assert_eq!(rep.channels, ch);
        assert_eq!(rep.valid_bits, bits);
        assert_eq!(rep.pcm_sha256, expected_sha, "SHA mismatch on {file}");
        assert!(rep.dsp_bypass_bit_exact, "DSP unity bypass failed on {file}");
    }

    let m03 = m03_fixtures_dir();
    let extra_lossless = [
        ("wav-f32-48000-stereo.wav", "WAV_PCM", 48_000, 2, 32, 96_000),
        ("wav-s24-48000-mono.wav", "WAV_PCM", 48_000, 1, 24, 72_000),
        ("flac-16-48000-mono.flac", "FLAC", 48_000, 1, 16, 72_000),
        ("alac-24-96000-stereo.m4a", "ALAC", 96_000, 2, 24, 192_000),
    ];
    for (file, expected_codec, rate, ch, bits, expected_frames) in extra_lossless {
        let rep = decode_reference_pcm_sha256(&m03.join(file)).expect(file);
        assert_eq!(rep.codec, expected_codec);
        assert!(rep.is_lossless);
        assert_eq!(rep.sample_rate_hz, rate);
        assert_eq!(rep.channels, ch);
        assert_eq!(rep.valid_bits, bits);
        assert_eq!(rep.decoded_frames, expected_frames);
        assert!(rep.dsp_bypass_bit_exact);
        assert!(rep.rms_amplitude > 0.10 && rep.rms_amplitude < 0.35);
    }
}

#[test]
fn all_protected_lossy_codecs_decode_seek_and_generate_waveforms_accurately() {
    let m03 = m03_fixtures_dir();

    // (filename, expected_codec, rate, channels, min_frames, max_frames, min_rms, max_rms)
    let lossy_cases = [
        (
            "mp3-cbr320-44100-stereo.mp3",
            Codec::Mp3,
            44_100,
            2,
            86_000,
            92_000,
            0.14,
            0.24,
        ),
        (
            "mp3-vbr2-48000-stereo.mp3",
            Codec::Mp3,
            48_000,
            2,
            94_000,
            100_000,
            0.14,
            0.24,
        ),
        (
            "mp3-mono-22050.mp3",
            Codec::Mp3,
            22_050,
            1,
            31_500,
            36_000,
            0.12,
            0.22,
        ),
        (
            "aac-lc-256k-44100-stereo.m4a",
            Codec::Aac,
            44_100,
            2,
            86_000,
            92_000,
            0.14,
            0.24,
        ),
        (
            "aac-adts-192k-48000-stereo.aac",
            Codec::Aac,
            48_000,
            2,
            94_000,
            100_000,
            0.14,
            0.24,
        ),
        (
            "vorbis-q6-44100-stereo.ogg",
            Codec::Vorbis,
            44_100,
            2,
            86_000,
            91_000,
            0.14,
            0.24,
        ),
        (
            "vorbis-mono-48000.ogg",
            Codec::Vorbis,
            48_000,
            1,
            70_000,
            74_000,
            0.12,
            0.22,
        ),
        (
            "opus-128k-48000-stereo.opus",
            Codec::Opus,
            48_000,
            2,
            94_000,
            98_500,
            0.13,
            0.25,
        ),
        (
            "opus-mono-48000.opus",
            Codec::Opus,
            48_000,
            1,
            70_000,
            74_500,
            0.12,
            0.22,
        ),
        (
            "opus-webm-128k-48000-stereo.webm",
            Codec::Opus,
            48_000,
            2,
            94_000,
            98_500,
            0.13,
            0.25,
        ),
        // Misleading extension: AAC inside .m4a renamed to .flac MUST report Codec::Aac (never FLAC!)
        (
            "misleading-aac-named-as-flac.flac",
            Codec::Aac,
            44_100,
            2,
            86_000,
            92_000,
            0.14,
            0.24,
        ),
        // Malformed ID3v2 header prepended to valid MP3
        (
            "mp3-malformed-id3-metadata.mp3",
            Codec::Mp3,
            44_100,
            2,
            86_000,
            92_000,
            0.14,
            0.24,
        ),
    ];

    for (file, expected_codec, rate, ch, min_frames, max_frames, min_rms, max_rms) in lossy_cases {
        let path = m03.join(file);
        let rep = decode_reference_pcm_sha256(&path)
            .unwrap_or_else(|e| panic!("Failed decoding {file}: {e:?}"));
        assert_eq!(rep.codec, expected_codec.as_str(), "wrong codec for {file}");
        assert!(!rep.is_lossless, "{file} should be classified lossy");
        assert_eq!(rep.sample_rate_hz, rate, "rate mismatch on {file}");
        assert_eq!(rep.channels, ch, "channel mismatch on {file}");
        assert!(
            (min_frames..=max_frames).contains(&rep.decoded_frames),
            "{file} decoded_frames {} outside [{min_frames}..={max_frames}]",
            rep.decoded_frames
        );
        assert!(
            rep.rms_amplitude >= min_rms && rep.rms_amplitude <= max_rms,
            "{file} RMS {:.4} outside [{min_rms}..={max_rms}]",
            rep.rms_amplitude
        );
        assert!(
            rep.peak_amplitude > 0.18 && rep.peak_amplitude <= 1.0,
            "{file} peak {:.4} unexpected",
            rep.peak_amplitude
        );
        assert!(rep.dsp_bypass_bit_exact, "{file} DSP bypass must be exact");

        // Verify pure-Rust waveform generation works across all lossy codecs (0 FFmpeg)
        let peaks = compute_waveform_peaks(&path, 96).expect("waveform peaks");
        assert_eq!(peaks.len(), 96);
        assert!(peaks.iter().any(|&p| p > 0.5), "{file} waveform peaks flat");

        // Verify seek to 0.5s works cleanly on seekable containers (exclude raw headerless ADTS if coarse-only)
        let mut dec = LocalDecoder::open(&path, 7).expect("open for seek");
        assert_eq!(dec.codec(), expected_codec);
        assert_eq!(dec.format().encoding(), SampleEncoding::Float32);
        let half_sec_frame = u64::from(rate) / 2;
        if file != "aac-adts-192k-48000-stereo.aac" {
            let tok = dec.token();
            let new_tok = dec
                .seek(tok, half_sec_frame)
                .unwrap_or_else(|e| panic!("Seek failed on {file}: {e:?}"));
            let pkt = dec
                .next_pcm(new_tok)
                .unwrap_or_else(|e| panic!("Post-seek decode failed on {file}: {e:?}"))
                .expect("expected audio frames after 0.5s seek");
            assert!(!pkt.is_empty());
        }
    }
}

#[test]
fn corrupt_truncated_missing_and_unsupported_codecs_fail_closed_without_panic() {
    let m03 = m03_fixtures_dir();

    // Non-existent file -> SourceIo
    let missing = LocalDecoder::open(&m03.join("does-not-exist-999.flac"), 1);
    assert!(matches!(missing, Err(DecodeError::SourceIo)));

    // Zero-byte file -> Corrupt
    let zero = LocalDecoder::open(&m03.join("neg-empty-zero.mp3"), 1);
    assert!(matches!(zero, Err(DecodeError::Corrupt)));

    // Corrupt Ogg/Opus garbage -> Corrupt
    let garbage = decode_reference_pcm_sha256(&m03.join("neg-corrupt-garbage.opus"));
    assert!(matches!(
        garbage,
        Err(DecodeError::Corrupt | DecodeError::Unsupported)
    ));

    // Mid-stream truncated FLAC (45% of file) -> Corrupt on full decode
    let truncated = decode_reference_pcm_sha256(&m03.join("neg-truncated-midstream.flac"));
    assert!(matches!(truncated, Err(DecodeError::Corrupt)));

    // Unsupported AC-3 inside valid MP4 container -> Unsupported
    let ac3 = LocalDecoder::open(&m03.join("neg-unsupported-ac3-in-mp4.m4a"), 1);
    assert!(matches!(ac3, Err(DecodeError::Unsupported)));

    // Unsupported DSD .dsf header -> Unsupported or Corrupt (never accepted!)
    let dsd = LocalDecoder::open(&m03.join("neg-unsupported-dsd.dsf"), 1);
    assert!(matches!(
        dsd,
        Err(DecodeError::Unsupported | DecodeError::Corrupt)
    ));

    // Pre-cancelled waveform computation aborts immediately with DecodeError::Cancelled
    let cancelled = AtomicBool::new(true);
    let cancel_res = compute_waveform_peaks_cancellable(
        &m03.join("opus-128k-48000-stereo.opus"),
        128,
        &cancelled,
    );
    assert!(matches!(cancel_res, Err(DecodeError::Cancelled)));
}
