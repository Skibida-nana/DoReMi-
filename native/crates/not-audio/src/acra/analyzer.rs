use std::{
    f64::consts::PI,
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
};

use crate::{Codec, DecodeError, LocalDecoder, PcmFormat, SampleEncoding};

const BLOCK_FRAMES: usize = 4096;
const FFT_SPECTRUM_SIZE: usize = 4096;
const STFT_SIZE: usize = 2048;
const STFT_HOP: usize = 1024;
const MAX_WAVEFORM_BINS: usize = 256;
const MAX_SPECTROGRAM_FRAMES: usize = 128;
const SPECTROGRAM_FREQ_BINS: usize = 64;

#[derive(Clone, Debug)]
pub struct WaveformBin {
    pub min: f64,
    pub max: f64,
    pub rms: f64,
}

#[derive(Clone, Debug)]
pub struct AnalyzeReport {
    pub contract_version: &'static str,
    pub codec: &'static str,
    pub sample_rate_hz: u32,
    pub valid_bit_depth: u8,
    pub channels: u16,
    pub total_frames: u64,
    pub duration_sec: f64,
    pub sample_peak_linear: f64,
    pub sample_peak_dbfs: f64,
    pub true_peak_dbtp: f64,
    pub rms_dbfs: f64,
    pub crest_factor_db: f64,
    pub integrated_loudness_lufs: Option<f64>,
    pub short_term_max_lufs: Option<f64>,
    pub loudness_range_lu: Option<f64>,
    pub dc_offset_per_channel: Vec<f64>,
    pub channel_balance_db: Option<f64>,
    pub clipped_samples: u64,
    pub clipped_segments: u64,
    pub silence_duration_sec: f64,
    pub bandwidth_indicator: &'static str,
    pub decode_errors: u64,
    pub waveform_bins: Vec<WaveformBin>,
    pub spectrum_bins_db: Vec<f64>,
    pub spectrogram_frames: usize,
    pub spectrogram_bins: usize,
    pub spectrogram_matrix_db: Vec<Vec<f64>>,
}

#[derive(Debug)]
pub enum AnalyzeError {
    Decode(DecodeError),
    Cancelled,
}

impl From<DecodeError> for AnalyzeError {
    fn from(value: DecodeError) -> Self {
        match value {
            DecodeError::Cancelled => Self::Cancelled,
            other => Self::Decode(other),
        }
    }
}

fn to_db(linear: f64) -> f64 {
    if linear <= 1e-12 {
        -120.0
    } else {
        20.0 * linear.log10()
    }
}

fn valid_bits_of(encoding: SampleEncoding) -> u8 {
    match encoding {
        SampleEncoding::Int16 => 16,
        SampleEncoding::Int24Packed | SampleEncoding::Int24In32 => 24,
        SampleEncoding::Int32 | SampleEncoding::Float32 => 32,
    }
}

fn codec_str(codec: Codec) -> &'static str {
    match codec {
        Codec::Flac => "flac",
        Codec::Alac => "alac",
        Codec::WavPcm => "wav-pcm",
        Codec::Mp3 => "mp3",
        Codec::Aac => "aac",
        Codec::Vorbis => "vorbis",
        Codec::Opus => "opus",
    }
}

// ITU-R BS.1770-4 Annex 2 4x polyphase FIR coefficients (normalized so each phase sums to 1.0)
const TRUE_PEAK_TAPS: [[f64; 12]; 4] = [
    [0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    [
        0.001708984375,
        -0.01171875,
        0.01904296875,
        -0.0361328125,
        0.0888671875,
        0.903564453125,
        0.0703125,
        -0.0439453125,
        0.025390625,
        -0.0146484375,
        0.005615234375,
        -0.008056640625,
    ],
    [
        -0.0029296875,
        0.00732421875,
        -0.02197265625,
        0.0498046875,
        -0.12353515625,
        0.59130859375,
        0.59130859375,
        -0.12353515625,
        0.0498046875,
        -0.02197265625,
        0.00732421875,
        -0.0029296875,
    ],
    [
        -0.008056640625,
        0.005615234375,
        -0.0146484375,
        0.025390625,
        -0.0439453125,
        0.0703125,
        0.903564453125,
        0.0888671875,
        -0.0361328125,
        0.01904296875,
        -0.01171875,
        0.001708984375,
    ],
];

#[derive(Clone, Copy)]
struct Biquad {
    b0: f64,
    b1: f64,
    b2: f64,
    a1: f64,
    a2: f64,
    z1: f64,
    z2: f64,
}

impl Biquad {
    fn new(b0: f64, b1: f64, b2: f64, a1: f64, a2: f64) -> Self {
        Self {
            b0,
            b1,
            b2,
            a1,
            a2,
            z1: 0.0,
            z2: 0.0,
        }
    }

    fn process(&mut self, x: f64) -> f64 {
        let y = self.b0 * x + self.z1;
        self.z1 = self.b1 * x - self.a1 * y + self.z2;
        self.z2 = self.b2 * x - self.a2 * y;
        y
    }
}

fn bs1770_k_weight_filters(sample_rate_hz: u32) -> (Biquad, Biquad) {
    // Stage 1: +4 dB high-shelf (~1681.97 Hz), Stage 2: RLB high-pass (~38.14 Hz)
    // Exact ITU-R BS.1770-4 coefficients at 48 kHz; bilinear transform for arbitrary sample rates.
    if sample_rate_hz == 48_000 {
        let pre = Biquad::new(
            1.53512485958697,
            -2.69169618940638,
            1.19839281085285,
            -1.69065929318241,
            0.73248077421585,
        );
        let rlb = Biquad::new(1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621);
        return (pre, rlb);
    }

    let fs = f64::from(sample_rate_hz);
    // Stage 1 high-shelf
    let f0 = 1681.974450955533;
    let g_db = 3.999843853973347;
    let q = 0.7071752369554196;
    let k = (PI * f0 / fs).tan();
    let vh = 10.0_f64.powf(g_db / 20.0);
    let vb = vh.powf(0.4996667741545416);
    let a0 = 1.0 + k / q + k * k;
    let pre = Biquad::new(
        (vh + vb * k / q + k * k) / a0,
        2.0 * (k * k - vh) / a0,
        (vh - vb * k / q + k * k) / a0,
        2.0 * (k * k - 1.0) / a0,
        (1.0 - k / q + k * k) / a0,
    );

    // Stage 2 RLB high-pass
    let f0_hp = 38.13547087602444;
    let q_hp = 0.5003270373238773;
    let k_hp = (PI * f0_hp / fs).tan();
    let a0_hp = 1.0 + k_hp / q_hp + k_hp * k_hp;
    let rlb = Biquad::new(
        1.0 / a0_hp,
        -2.0 / a0_hp,
        1.0 / a0_hp,
        2.0 * (k_hp * k_hp - 1.0) / a0_hp,
        (1.0 - k_hp / q_hp + k_hp * k_hp) / a0_hp,
    );
    (pre, rlb)
}

fn fft_radix2_power(samples: &[f64], fft_size: usize) -> Vec<f64> {
    let mut re = vec![0.0_f64; fft_size];
    let mut im = vec![0.0_f64; fft_size];
    let n = fft_size as f64;
    let mut win_sum = 0.0_f64;
    for (i, &s) in samples.iter().take(fft_size).enumerate() {
        let w = 0.5 * (1.0 - (2.0 * PI * (i as f64) / (n - 1.0)).cos());
        re[i] = s * w;
        win_sum += w;
    }

    // Bit-reversal permutation
    let mut j = 0usize;
    for i in 1..fft_size {
        let mut bit = fft_size >> 1;
        while (j & bit) != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j ^= bit;
        if i < j {
            re.swap(i, j);
        }
    }

    let mut len = 2usize;
    while len <= fft_size {
        let ang = -2.0 * PI / (len as f64);
        let wlen_re = ang.cos();
        let wlen_im = ang.sin();
        let half = len / 2;
        for i in (0..fft_size).step_by(len) {
            let mut w_re = 1.0;
            let mut w_im = 0.0;
            for k in 0..half {
                let u_re = re[i + k];
                let u_im = im[i + k];
                let v_re = re[i + k + half] * w_re - im[i + k + half] * w_im;
                let v_im = re[i + k + half] * w_im + im[i + k + half] * w_re;
                re[i + k] = u_re + v_re;
                im[i + k] = u_im + v_im;
                re[i + k + half] = u_re - v_re;
                im[i + k + half] = u_im - v_im;
                let next_re = w_re * wlen_re - w_im * wlen_im;
                w_im = w_re * wlen_im + w_im * wlen_re;
                w_re = next_re;
            }
        }
        len <<= 1;
    }

    let scale = if win_sum > 0.0 { 2.0 / win_sum } else { 1.0 };
    let bins = fft_size / 2;
    let mut mag_sq = Vec::with_capacity(bins);
    for k in 0..bins {
        let m = (re[k] * re[k] + im[k] * im[k]).sqrt() * scale;
        mag_sq.push(m * m);
    }
    mag_sq
}

fn decode_pcm_to_f64(bytes: &[u8], fmt: PcmFormat, out: &mut Vec<f64>) {
    out.clear();
    let ch = usize::from(fmt.channels());
    match fmt.encoding() {
        SampleEncoding::Int16 => {
            for frame in bytes.chunks_exact(ch * 2) {
                for c in 0..ch {
                    let s = i16::from_le_bytes([frame[c * 2], frame[c * 2 + 1]]);
                    out.push(f64::from(s) / 32768.0);
                }
            }
        }
        SampleEncoding::Int24Packed => {
            for frame in bytes.chunks_exact(ch * 3) {
                for c in 0..ch {
                    let b0 = i32::from(frame[c * 3]);
                    let b1 = i32::from(frame[c * 3 + 1]) << 8;
                    let b2 = i32::from(frame[c * 3 + 2] as i8) << 16;
                    out.push(f64::from(b0 | b1 | b2) / 8_388_608.0);
                }
            }
        }
        SampleEncoding::Int24In32 => {
            for frame in bytes.chunks_exact(ch * 4) {
                for c in 0..ch {
                    let raw = i32::from_le_bytes([
                        frame[c * 4],
                        frame[c * 4 + 1],
                        frame[c * 4 + 2],
                        frame[c * 4 + 3],
                    ]);
                    out.push(f64::from(raw >> 8) / 8_388_608.0);
                }
            }
        }
        SampleEncoding::Int32 => {
            for frame in bytes.chunks_exact(ch * 4) {
                for c in 0..ch {
                    let raw = i32::from_le_bytes([
                        frame[c * 4],
                        frame[c * 4 + 1],
                        frame[c * 4 + 2],
                        frame[c * 4 + 3],
                    ]);
                    out.push(f64::from(raw) / 2_147_483_648.0);
                }
            }
        }
        SampleEncoding::Float32 => {
            for frame in bytes.chunks_exact(ch * 4) {
                for c in 0..ch {
                    let raw = f32::from_le_bytes([
                        frame[c * 4],
                        frame[c * 4 + 1],
                        frame[c * 4 + 2],
                        frame[c * 4 + 3],
                    ]);
                    out.push(if raw.is_finite() { f64::from(raw) } else { 0.0 });
                }
            }
        }
    }
}

pub fn analyze_file(path: &Path, cancel: &AtomicBool) -> Result<AnalyzeReport, AnalyzeError> {
    if cancel.load(Ordering::Relaxed) {
        return Err(AnalyzeError::Cancelled);
    }

    let mut decoder = LocalDecoder::open(path, 1)?;
    let fmt = decoder.format();
    let channels = usize::from(fmt.channels());
    let sample_rate_hz = fmt.sample_rate_hz();
    let expected_total = decoder.total_frames();

    let token = decoder.token();
    let mut samples_f64 = Vec::with_capacity(BLOCK_FRAMES * channels);

    let mut total_frames: u64 = 0;
    let mut sample_peak_linear = 0.0_f64;
    let mut true_peak_linear = 0.0_f64;
    let mut sum_sq_all = 0.0_f64;
    let mut sum_per_ch = vec![0.0_f64; channels];
    let mut sum_sq_per_ch = vec![0.0_f64; channels];

    // Clipping & silence (include 16-bit positive full scale +32767/32768 = 0.99996948)
    let clip_thresh = 1.0 - (1.0 / 32768.0) - 1e-7;
    let mut clipped_samples: u64 = 0;
    let mut clipped_segments: u64 = 0;
    let mut clip_run_per_ch = vec![0usize; channels];
    let mut silence_frames: u64 = 0;

    // 4x True peak FIR history (12 taps per channel)
    let mut tp_hist = vec![[0.0_f64; 12]; channels];

    // BS.1770 K-weighted filters + 100ms sub-block energies
    let (pre_proto, rlb_proto) = bs1770_k_weight_filters(sample_rate_hz);
    let mut k_filters = vec![(pre_proto, rlb_proto); channels];
    let subblock_frames = ((sample_rate_hz as f64) * 0.1).round().max(1.0) as usize;
    let mut subblock_energy_acc = vec![0.0_f64; channels];
    let mut subblock_count = 0usize;
    let mut subblock_mean_energies: Vec<Vec<f64>> = vec![Vec::new(); channels];

    // Bounded waveform bins
    let bin_target = MAX_WAVEFORM_BINS;
    let frames_per_bin = expected_total
        .map(|t| (t / bin_target as u64).max(1))
        .unwrap_or(2048);
    let mut waveform_bins: Vec<WaveformBin> = Vec::with_capacity(bin_target);
    let mut wf_min = f64::INFINITY;
    let mut wf_max = f64::NEG_INFINITY;
    let mut wf_sq = 0.0_f64;
    let mut wf_n = 0u64;

    // Mono ring for FFT Spectrum (4096) & STFT Spectrogram (2048/1024)
    let mut mono_accum: Vec<f64> = Vec::with_capacity(FFT_SPECTRUM_SIZE * 2);
    let mut spec_power_sum = vec![0.0_f64; FFT_SPECTRUM_SIZE / 2];
    let mut spec_windows = 0u64;
    let mut stft_frames_raw: Vec<Vec<f64>> = Vec::new();
    let mut stft_cursor = 0usize;

    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(AnalyzeError::Cancelled);
        }
        let Some(raw_slice) = decoder.next_pcm(token)? else {
            break;
        };
        decode_pcm_to_f64(raw_slice, fmt, &mut samples_f64);
        let frames = samples_f64.len() / channels;
        total_frames += frames as u64;

        for f in 0..frames {
            let mut mono = 0.0_f64;
            let mut frame_silent = true;
            for c in 0..channels {
                let s = samples_f64[f * channels + c];
                let abs_s = s.abs();
                if abs_s > sample_peak_linear {
                    sample_peak_linear = abs_s;
                }
                if abs_s >= 1e-6 {
                    frame_silent = false;
                }
                sum_sq_all += s * s;
                sum_per_ch[c] += s;
                sum_sq_per_ch[c] += s * s;

                // Clipping
                if abs_s >= clip_thresh {
                    clipped_samples += 1;
                    clip_run_per_ch[c] += 1;
                    if clip_run_per_ch[c] == 3 {
                        clipped_segments += 1;
                    }
                } else {
                    clip_run_per_ch[c] = 0;
                }

                // 4x True Peak polyphase FIR
                let hist = &mut tp_hist[c];
                hist.copy_within(1..12, 0);
                hist[11] = s;
                for phase in &TRUE_PEAK_TAPS {
                    let mut acc = 0.0_f64;
                    for t in 0..12 {
                        acc += hist[t] * phase[t];
                    }
                    let a = acc.abs();
                    if a > true_peak_linear {
                        true_peak_linear = a;
                    }
                }

                // BS.1770 K-weighting
                let (pre, rlb) = &mut k_filters[c];
                let k_val = rlb.process(pre.process(s));
                subblock_energy_acc[c] += k_val * k_val;

                mono += s;
            }
            mono /= channels as f64;
            mono_accum.push(mono);

            if frame_silent {
                silence_frames += 1;
            }

            // Waveform bin
            if mono < wf_min {
                wf_min = mono;
            }
            if mono > wf_max {
                wf_max = mono;
            }
            wf_sq += mono * mono;
            wf_n += 1;
            if wf_n >= frames_per_bin && waveform_bins.len() < bin_target {
                waveform_bins.push(WaveformBin {
                    min: wf_min,
                    max: wf_max,
                    rms: (wf_sq / wf_n as f64).sqrt(),
                });
                wf_min = f64::INFINITY;
                wf_max = f64::NEG_INFINITY;
                wf_sq = 0.0;
                wf_n = 0;
            }

            // BS.1770 100ms subblock
            subblock_count += 1;
            if subblock_count >= subblock_frames {
                for c in 0..channels {
                    subblock_mean_energies[c].push(subblock_energy_acc[c] / subblock_count as f64);
                    subblock_energy_acc[c] = 0.0;
                }
                subblock_count = 0;
            }
        }

        // Process STFT frames (2048-pt, hop 1024)
        while stft_cursor + STFT_SIZE <= mono_accum.len() {
            let pwr =
                fft_radix2_power(&mono_accum[stft_cursor..stft_cursor + STFT_SIZE], STFT_SIZE);
            let bin_group = (STFT_SIZE / 2) / SPECTROGRAM_FREQ_BINS;
            let mut downsampled = Vec::with_capacity(SPECTROGRAM_FREQ_BINS);
            for b in 0..SPECTROGRAM_FREQ_BINS {
                let start = b * bin_group;
                let end = start + bin_group;
                let max_p = pwr[start..end].iter().copied().fold(0.0_f64, f64::max);
                downsampled.push(if max_p <= 1e-24 {
                    -120.0
                } else {
                    10.0 * max_p.log10()
                });
            }
            stft_frames_raw.push(downsampled);
            stft_cursor += STFT_HOP;
        }

        // Process 4096-pt spectrum windows and drain processed prefix to bound RAM
        while mono_accum.len() >= FFT_SPECTRUM_SIZE && stft_cursor >= FFT_SPECTRUM_SIZE {
            let pwr = fft_radix2_power(&mono_accum[..FFT_SPECTRUM_SIZE], FFT_SPECTRUM_SIZE);
            for (dst, &v) in spec_power_sum.iter_mut().zip(pwr.iter()) {
                *dst += v;
            }
            spec_windows += 1;
            mono_accum.drain(..FFT_SPECTRUM_SIZE);
            stft_cursor -= FFT_SPECTRUM_SIZE;
        }
    }

    if wf_n > 0 && waveform_bins.len() < bin_target {
        waveform_bins.push(WaveformBin {
            min: wf_min,
            max: wf_max,
            rms: (wf_sq / wf_n as f64).sqrt(),
        });
    }
    if spec_windows == 0 && !mono_accum.is_empty() {
        let pwr = fft_radix2_power(&mono_accum, FFT_SPECTRUM_SIZE);
        for (dst, &v) in spec_power_sum.iter_mut().zip(pwr.iter()) {
            *dst += v;
        }
        spec_windows = 1;
    }

    let spectrum_bins_db: Vec<f64> = spec_power_sum
        .iter()
        .map(|&p| {
            let avg = p / (spec_windows.max(1) as f64);
            if avg <= 1e-24 {
                -120.0
            } else {
                10.0 * avg.log10()
            }
        })
        .collect();

    let spectrogram_matrix_db = downsample_spectrogram(&stft_frames_raw, MAX_SPECTROGRAM_FRAMES);

    let total_samples = (total_frames * channels as u64).max(1);
    let rms_linear = (sum_sq_all / total_samples as f64).sqrt();
    let sample_peak_dbfs = to_db(sample_peak_linear);
    let true_peak_dbtp = to_db(true_peak_linear.max(sample_peak_linear));
    let rms_dbfs = to_db(rms_linear);
    let crest_factor_db = (sample_peak_dbfs - rms_dbfs).max(0.0);

    let dc_offset_per_channel: Vec<f64> = sum_per_ch
        .iter()
        .map(|&s| s / (total_frames.max(1) as f64))
        .collect();

    let channel_balance_db = if channels >= 2 {
        let l_rms = (sum_sq_per_ch[0] / (total_frames.max(1) as f64)).sqrt();
        let r_rms = (sum_sq_per_ch[1] / (total_frames.max(1) as f64)).sqrt();
        Some(to_db(l_rms) - to_db(r_rms))
    } else {
        None
    };

    let (integrated_loudness_lufs, short_term_max_lufs, loudness_range_lu) =
        compute_bs1770_loudness(&subblock_mean_energies);

    let bandwidth_indicator =
        detect_bandwidth_indicator(&spectrum_bins_db, sample_rate_hz, sample_peak_linear);

    Ok(AnalyzeReport {
        contract_version: "acra-analyzer-v1",
        codec: codec_str(decoder.codec()),
        sample_rate_hz,
        valid_bit_depth: valid_bits_of(fmt.encoding()),
        channels: fmt.channels(),
        total_frames,
        duration_sec: total_frames as f64 / f64::from(sample_rate_hz),
        sample_peak_linear,
        sample_peak_dbfs,
        true_peak_dbtp,
        rms_dbfs,
        crest_factor_db,
        integrated_loudness_lufs,
        short_term_max_lufs,
        loudness_range_lu,
        dc_offset_per_channel,
        channel_balance_db,
        clipped_samples,
        clipped_segments,
        silence_duration_sec: silence_frames as f64 / f64::from(sample_rate_hz),
        bandwidth_indicator,
        decode_errors: 0,
        waveform_bins,
        spectrum_bins_db,
        spectrogram_frames: spectrogram_matrix_db.len(),
        spectrogram_bins: SPECTROGRAM_FREQ_BINS,
        spectrogram_matrix_db,
    })
}

fn downsample_spectrogram(frames: &[Vec<f64>], max_frames: usize) -> Vec<Vec<f64>> {
    if frames.len() <= max_frames {
        return frames.to_vec();
    }
    let step = frames.len() as f64 / max_frames as f64;
    let mut out = Vec::with_capacity(max_frames);
    for i in 0..max_frames {
        let start = (i as f64 * step).floor() as usize;
        let end = (((i + 1) as f64 * step).ceil() as usize)
            .min(frames.len())
            .max(start + 1);
        let mut merged = vec![-120.0_f64; SPECTROGRAM_FREQ_BINS];
        for row in &frames[start..end] {
            for (dst, &v) in merged.iter_mut().zip(row.iter()) {
                if v > *dst {
                    *dst = v;
                }
            }
        }
        out.push(merged);
    }
    out
}

fn compute_bs1770_loudness(subblocks: &[Vec<f64>]) -> (Option<f64>, Option<f64>, Option<f64>) {
    if subblocks.is_empty() || subblocks[0].len() < 4 {
        return (None, None, None);
    }
    let ch_count = subblocks.len();
    let n_sub = subblocks[0].len();
    let mut block_loudness = Vec::with_capacity(n_sub.saturating_sub(3));
    for i in 0..=n_sub - 4 {
        let mut weighted_sum = 0.0_f64;
        for (c, ch) in subblocks.iter().enumerate() {
            let weight = if ch_count >= 5 && (c == 3 || c == 4) {
                1.41
            } else {
                1.0
            };
            let mean4 = 0.25 * (ch[i] + ch[i + 1] + ch[i + 2] + ch[i + 3]);
            weighted_sum += weight * mean4;
        }
        if weighted_sum > 1e-12 {
            block_loudness.push((-0.691 + 10.0 * weighted_sum.log10(), weighted_sum));
        }
    }

    // Absolute gate -70 LUFS
    let abs_gated: Vec<(f64, f64)> = block_loudness
        .iter()
        .copied()
        .filter(|&(l, _)| l > -70.0)
        .collect();
    if abs_gated.is_empty() {
        return (None, None, None);
    }
    let avg_abs_energy = abs_gated.iter().map(|&(_, e)| e).sum::<f64>() / abs_gated.len() as f64;
    let gamma_r = -0.691 + 10.0 * avg_abs_energy.log10() - 10.0;

    let rel_gated: Vec<(f64, f64)> = abs_gated
        .iter()
        .copied()
        .filter(|&(l, _)| l > gamma_r)
        .collect();
    let integrated = if rel_gated.is_empty() {
        None
    } else {
        let e = rel_gated.iter().map(|&(_, en)| en).sum::<f64>() / rel_gated.len() as f64;
        Some(-0.691 + 10.0 * e.log10())
    };

    // Short-term (3.0s = 30 subblocks)
    let mut st_values = Vec::new();
    if n_sub >= 30 {
        for i in 0..=n_sub - 30 {
            let mut weighted_sum = 0.0_f64;
            for (c, ch) in subblocks.iter().enumerate() {
                let weight = if ch_count >= 5 && (c == 3 || c == 4) {
                    1.41
                } else {
                    1.0
                };
                let mean30 = ch[i..i + 30].iter().sum::<f64>() / 30.0;
                weighted_sum += weight * mean30;
            }
            if weighted_sum > 1e-12 {
                st_values.push(-0.691 + 10.0 * weighted_sum.log10());
            }
        }
    }
    let short_term_max = st_values.iter().copied().reduce(f64::max);
    let mut st_abs: Vec<f64> = st_values.into_iter().filter(|&v| v > -70.0).collect();
    let lra = if st_abs.len() >= 2 {
        st_abs.sort_by(|a, b| a.total_cmp(b));
        let lo = st_abs[(st_abs.len() as f64 * 0.10) as usize];
        let hi = st_abs[((st_abs.len() - 1) as f64 * 0.95) as usize];
        Some((hi - lo).max(0.0))
    } else {
        None
    };

    (integrated, short_term_max, lra)
}

fn detect_bandwidth_indicator(
    spectrum_db: &[f64],
    sample_rate_hz: u32,
    sample_peak_linear: f64,
) -> &'static str {
    if sample_peak_linear < 1e-4 || spectrum_db.is_empty() || sample_rate_hz < 44_100 {
        return "NOT_AVAILABLE";
    }
    let nyquist = f64::from(sample_rate_hz) / 2.0;
    let bins = spectrum_db.len();
    let bin_for_freq = |hz: f64| -> usize {
        ((hz / nyquist) * (bins as f64))
            .round()
            .clamp(0.0, (bins - 1) as f64) as usize
    };
    let mid_avg = spectrum_db[bin_for_freq(1000.0)..bin_for_freq(8000.0)]
        .iter()
        .sum::<f64>()
        / (bin_for_freq(8000.0) - bin_for_freq(1000.0)).max(1) as f64;
    let high_avg = spectrum_db[bin_for_freq(17_000.0)..bin_for_freq(20_000.0)]
        .iter()
        .sum::<f64>()
        / (bin_for_freq(20_000.0) - bin_for_freq(17_000.0)).max(1) as f64;
    if mid_avg - high_avg > 55.0 && high_avg < -95.0 {
        "POTENTIAL_BANDWIDTH_LIMITATION"
    } else {
        "FULL_BAND"
    }
}
