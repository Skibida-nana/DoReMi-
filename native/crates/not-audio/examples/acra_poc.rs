use std::{
    env, fs,
    path::{Path, PathBuf},
    sync::atomic::AtomicBool,
    time::Instant,
};

use not_audio::acra::{AnalyzeReport, ConvertTargetFormat, analyze_file, convert_file};

fn escape_json(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

fn fmt_opt_f64(v: Option<f64>) -> String {
    match v {
        Some(x) if x.is_finite() => format!("{x:.4}"),
        _ => "null".to_string(),
    }
}

fn report_to_json(r: &AnalyzeReport) -> String {
    let dc_list: Vec<String> = r
        .dc_offset_per_channel
        .iter()
        .map(|v| format!("{v:.8}"))
        .collect();
    let wf_preview: Vec<String> = r
        .waveform_bins
        .iter()
        .take(8)
        .map(|b| {
            format!(
                "{{\"min\":{:.5},\"max\":{:.5},\"rms\":{:.5}}}",
                b.min, b.max, b.rms
            )
        })
        .collect();
    format!(
        "{{\n  \"contractVersion\": \"{}\",\n  \"fileInfo\": {{\"codec\": \"{}\", \"sampleRateHz\": {}, \"validBitDepth\": {}, \"channels\": {}, \"totalFrames\": {}, \"durationSec\": {:.4}}},\n  \"signalMetrics\": {{\"samplePeakLinear\": {:.6}, \"samplePeakDbfs\": {:.4}, \"truePeakDbtp\": {:.4}, \"rmsDbfs\": {:.4}, \"crestFactorDb\": {:.4}, \"integratedLoudnessLufs\": {}, \"shortTermMaxLufs\": {}, \"loudnessRangeLu\": {}, \"dcOffsetPerChannel\": [{}], \"channelBalanceDb\": {}}},\n  \"diagnostics\": {{\"clippedSamples\": {}, \"clippedSegments\": {}, \"silenceDurationSec\": {:.4}, \"bandwidthIndicator\": \"{}\", \"decodeErrors\": {}}},\n  \"visualSummary\": {{\"waveformBinCount\": {}, \"spectrumBinCount\": {}, \"spectrogramFrames\": {}, \"spectrogramBins\": {}, \"waveformPreview\": [{}]}}\n}}",
        r.contract_version,
        r.codec,
        r.sample_rate_hz,
        r.valid_bit_depth,
        r.channels,
        r.total_frames,
        r.duration_sec,
        r.sample_peak_linear,
        r.sample_peak_dbfs,
        r.true_peak_dbtp,
        r.rms_dbfs,
        r.crest_factor_db,
        fmt_opt_f64(r.integrated_loudness_lufs),
        fmt_opt_f64(r.short_term_max_lufs),
        fmt_opt_f64(r.loudness_range_lu),
        dc_list.join(", "),
        fmt_opt_f64(r.channel_balance_db),
        r.clipped_samples,
        r.clipped_segments,
        r.silence_duration_sec,
        r.bandwidth_indicator,
        r.decode_errors,
        r.waveform_bins.len(),
        r.spectrum_bins_db.len(),
        r.spectrogram_frames,
        r.spectrogram_bins,
        wf_preview.join(", "),
    )
}

fn run_bench(out_path: &Path) -> Result<(), String> {
    let temp = env::temp_dir().join(format!("doremi-acra-bench-{}", std::process::id()));
    fs::create_dir_all(&temp).map_err(|e| e.to_string())?;
    let cancel = AtomicBool::new(false);

    let mut rows = Vec::new();
    for (name, rate, bits, secs) in [
        ("wav_16_44100_5s", 44_100u32, 16u16, 5u32),
        ("wav_24_96000_5s", 96_000u32, 24u16, 5u32),
    ] {
        let wav_in = temp.join(format!("{name}.wav"));
        let flac_out = temp.join(format!("{name}.flac"));
        let wav_round = temp.join(format!("{name}.round.wav"));
        write_sine_wav(&wav_in, rate, 2, bits, secs, 1000.0, 0.5).map_err(|e| e.to_string())?;

        let conv_flac = convert_file(
            &wav_in,
            &flac_out,
            ConvertTargetFormat::Flac,
            true,
            &cancel,
            None,
        )
        .map_err(|e| format!("convert flac failed: {e:?}"))?;
        let conv_wav = convert_file(
            &flac_out,
            &wav_round,
            ConvertTargetFormat::Wav,
            true,
            &cancel,
            None,
        )
        .map_err(|e| format!("convert wav failed: {e:?}"))?;

        let t_analyze = Instant::now();
        let report =
            analyze_file(&flac_out, &cancel).map_err(|e| format!("analyze failed: {e:?}"))?;
        let analyze_ms = t_analyze.elapsed().as_secs_f64() * 1000.0;

        let in_bytes = fs::metadata(&wav_in).map(|m| m.len()).unwrap_or(0);
        rows.push(format!(
            "    {{\"fixture\": \"{}\", \"inputBytes\": {}, \"flacBytes\": {}, \"wavToFlacMs\": {:.2}, \"flacToWavMs\": {:.2}, \"pcmVerified\": {}, \"analyzeMs\": {:.2}, \"samplePeakDbfs\": {:.4}, \"truePeakDbtp\": {:.4}, \"rmsDbfs\": {:.4}, \"integratedLufs\": {}}}",
            name,
            in_bytes,
            conv_flac.bytes_written,
            conv_flac.duration_ms,
            conv_wav.duration_ms,
            conv_flac.pcm_verified && conv_wav.pcm_verified,
            analyze_ms,
            report.sample_peak_dbfs,
            report.true_peak_dbtp,
            report.rms_dbfs,
            fmt_opt_f64(report.integrated_loudness_lufs),
        ));
    }

    if let Some(parent) = out_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = format!(
        "{{\n  \"benchmark\": \"ACRA-NRC13-Native-Rust\",\n  \"results\": [\n{}\n  ]\n}}\n",
        rows.join(",\n")
    );
    fs::write(out_path, &json).map_err(|e| e.to_string())?;
    let _ = fs::remove_dir_all(&temp);
    println!("Wrote benchmark to {}", out_path.display());
    Ok(())
}

fn write_sine_wav(
    path: &Path,
    sample_rate: u32,
    channels: u16,
    bits: u16,
    secs: u32,
    freq_hz: f64,
    amp: f64,
) -> std::io::Result<()> {
    let frames = sample_rate as usize * secs as usize;
    let bps = (bits / 8) as usize;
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

    for i in 0..frames {
        let s = (2.0 * std::f64::consts::PI * freq_hz * (i as f64) / f64::from(sample_rate)).sin()
            * amp;
        for _ in 0..channels {
            if bits == 16 {
                let v = (s * 32767.0).round() as i16;
                out.extend_from_slice(&v.to_le_bytes());
            } else {
                let v = (s * 8_388_607.0).round() as i32;
                let b = v.to_le_bytes();
                out.extend_from_slice(&b[0..3]);
            }
        }
    }
    fs::write(path, out)
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.is_empty() {
        eprintln!("Usage: acra_poc <convert <in> <out> | analyze <in> | bench <out.json>>");
        std::process::exit(2);
    }
    let cancel = AtomicBool::new(false);
    match args[0].as_str() {
        "convert" if args.len() >= 3 => {
            let input = PathBuf::from(&args[1]);
            let output = PathBuf::from(&args[2]);
            let target = match output
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase()
                .as_str()
            {
                "wav" => ConvertTargetFormat::Wav,
                "flac" => ConvertTargetFormat::Flac,
                "m4a" => ConvertTargetFormat::Alac,
                _ => ConvertTargetFormat::Wav,
            };
            match convert_file(&input, &output, target, false, &cancel, None) {
                Ok(res) => println!(
                    "{{\"inputCodec\":\"{}\",\"outputFormat\":\"{}\",\"sampleRateHz\":{},\"channels\":{},\"validBits\":{},\"totalFrames\":{},\"bytesWritten\":{},\"durationMs\":{:.2},\"pcmVerified\":{}}}",
                    escape_json(res.input_codec),
                    res.output_format,
                    res.sample_rate_hz,
                    res.channels,
                    res.valid_bits,
                    res.total_frames,
                    res.bytes_written,
                    res.duration_ms,
                    res.pcm_verified
                ),
                Err(e) => {
                    eprintln!("convert error: {e:?}");
                    std::process::exit(1);
                }
            }
        }
        "analyze" if args.len() >= 2 => {
            let input = PathBuf::from(&args[1]);
            match analyze_file(&input, &cancel) {
                Ok(r) => println!("{}", report_to_json(&r)),
                Err(e) => {
                    eprintln!("analyze error: {e:?}");
                    std::process::exit(1);
                }
            }
        }
        "bench" if args.len() >= 2 => {
            if let Err(e) = run_bench(Path::new(&args[1])) {
                eprintln!("bench error: {e}");
                std::process::exit(1);
            }
        }
        _ => {
            eprintln!("Invalid arguments");
            std::process::exit(2);
        }
    }
}
