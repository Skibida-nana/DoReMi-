use std::{env, f64::consts::PI, fs, path::Path, sync::atomic::AtomicBool};

use not_audio::acra::{
    AnalyzeError, ConvertError, ConvertTargetFormat, analyze_file, convert_file,
};

fn build_wav(path: &Path, sample_rate: u32, channels: u16, bits: u16, samples_per_ch: &[f64]) {
    let frames = samples_per_ch.len() / usize::from(channels);
    let bps = usize::from(bits / 8);
    let data_bytes = frames * usize::from(channels) * bps;
    let mut out = Vec::with_capacity(44 + data_bytes);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + data_bytes as u32).to_le_bytes());
    out.extend_from_slice(b"WAVE");
    out.extend_from_slice(b"fmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&channels.to_le_bytes());
    out.extend_from_slice(&sample_rate.to_le_bytes());
    out.extend_from_slice(&(sample_rate * u32::from(channels) * bps as u32).to_le_bytes());
    out.extend_from_slice(&(channels * bps as u16).to_le_bytes());
    out.extend_from_slice(&bits.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&(data_bytes as u32).to_le_bytes());

    for &s in samples_per_ch {
        let clamped = s.clamp(-1.0, 1.0);
        if bits == 16 {
            let v = (clamped * 32767.0).round() as i16;
            out.extend_from_slice(&v.to_le_bytes());
        } else {
            let v = (clamped * 8_388_607.0).round() as i32;
            let b = v.to_le_bytes();
            out.extend_from_slice(&b[0..3]);
        }
    }
    fs::write(path, out).unwrap();
}

#[test]
fn converter_lossless_roundtrip_16_and_24_bit_and_unsupported_alac() {
    let temp = env::temp_dir().join(format!("doremi-acra-conv-test-{}", std::process::id()));
    fs::create_dir_all(&temp).unwrap();
    let cancel = AtomicBool::new(false);

    for (tag, sr, bits) in [("16_44k", 44_100u32, 16u16), ("24_96k", 96_000u32, 24u16)] {
        let frames = sr as usize / 4;
        let mut samples = Vec::with_capacity(frames * 2);
        for i in 0..frames {
            let v = if i < 200 {
                0.0 // silence
            } else if i == 200 {
                0.95 // impulse
            } else {
                0.5 * (2.0 * PI * 1000.0 * (i as f64) / f64::from(sr)).sin()
            };
            samples.push(v);
            samples.push(-v * 0.8);
        }
        let wav_in = temp.join(format!("{tag}.wav"));
        let flac_out = temp.join(format!("{tag}.flac"));
        let wav_back = temp.join(format!("{tag}.back.wav"));
        build_wav(&wav_in, sr, 2, bits, &samples);

        let r1 = convert_file(
            &wav_in,
            &flac_out,
            ConvertTargetFormat::Flac,
            false,
            &cancel,
            None,
        )
        .unwrap();
        assert!(r1.pcm_verified);
        assert_eq!(r1.sample_rate_hz, sr);
        assert_eq!(r1.valid_bits, bits as u8);

        let r2 = convert_file(
            &flac_out,
            &wav_back,
            ConvertTargetFormat::Wav,
            false,
            &cancel,
            None,
        )
        .unwrap();
        assert!(r2.pcm_verified);
        assert_eq!(fs::read(&wav_in).unwrap(), fs::read(&wav_back).unwrap());

        let alac_err = convert_file(
            &wav_in,
            &temp.join(format!("{tag}.m4a")),
            ConvertTargetFormat::Alac,
            false,
            &cancel,
            None,
        );
        assert!(matches!(
            alac_err,
            Err(ConvertError::UnsupportedNativeEncoder(_))
        ));
    }

    // Cancellation leaves no temp file
    let wav_in = temp.join("16_44k.wav");
    let cancel_out = temp.join("cancelled.flac");
    let pre_cancel = AtomicBool::new(true);
    let err = convert_file(
        &wav_in,
        &cancel_out,
        ConvertTargetFormat::Flac,
        false,
        &pre_cancel,
        None,
    );
    assert!(matches!(err, Err(ConvertError::Cancelled)));
    assert!(!cancel_out.exists());

    let _ = fs::remove_dir_all(&temp);
}

#[test]
fn analyzer_verifies_sine_rms_peak_clipping_dc_and_fft_bin() {
    let temp = env::temp_dir().join(format!("doremi-acra-ana-test-{}", std::process::id()));
    fs::create_dir_all(&temp).unwrap();
    let cancel = AtomicBool::new(false);

    // 1) 1 kHz sine at 0.5 amplitude (~ -6.02 dBFS peak, ~ -9.03 dBFS RMS) + 0.05 DC offset on ch0
    let sr = 48_000u32;
    let frames = 48_000usize; // 1.0s
    let mut samples = Vec::with_capacity(frames * 2);
    for i in 0..frames {
        let s = 0.5 * (2.0 * PI * 1000.0 * (i as f64) / f64::from(sr)).sin();
        samples.push(s + 0.05);
        samples.push(s);
    }
    let sine_wav = temp.join("sine_dc.wav");
    build_wav(&sine_wav, sr, 2, 16, &samples);
    let rep = analyze_file(&sine_wav, &cancel).unwrap();
    assert!((rep.sample_peak_dbfs - (-5.19)).abs() < 0.35);
    assert!((rep.dc_offset_per_channel[0] - 0.05).abs() < 0.002);
    assert!(rep.dc_offset_per_channel[1].abs() < 0.002);
    // Find peak FFT bin -> should be near 1000 Hz (bin = 1000 * 4096 / 48000 ~= 85)
    let (peak_bin, _) = rep
        .spectrum_bins_db
        .iter()
        .enumerate()
        .skip(2)
        .max_by(|a, b| a.1.total_cmp(b.1))
        .unwrap();
    let peak_hz = (peak_bin as f64) * f64::from(sr) / 4096.0;
    assert!((peak_hz - 1000.0).abs() < 25.0, "peak_hz={peak_hz}");
    assert!(rep.integrated_loudness_lufs.is_some());

    // 2) Clipped segment fixture
    let mut clipped = vec![0.0; 4800 * 2];
    for i in 100..110 {
        clipped[i * 2] = 1.0;
    }
    let clip_wav = temp.join("clip.wav");
    build_wav(&clip_wav, sr, 2, 16, &clipped);
    let clip_rep = analyze_file(&clip_wav, &cancel).unwrap();
    assert!(clip_rep.clipped_samples >= 10);
    assert!(clip_rep.clipped_segments >= 1);

    // 3) Malformed file returns clean error without panic
    let bad_file = temp.join("corrupt.flac");
    fs::write(&bad_file, b"not a valid audio file").unwrap();
    assert!(matches!(
        analyze_file(&bad_file, &cancel),
        Err(AnalyzeError::Decode(_))
    ));

    let _ = fs::remove_dir_all(&temp);
}
