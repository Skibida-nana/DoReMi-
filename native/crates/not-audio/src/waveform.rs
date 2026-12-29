//! Pure-Rust static waveform generation (cancellable, zero FFmpeg) and lossless/lossy
//! reference PCM verification utilities.

use std::{
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::{
    Codec, DecodeError, LocalDecoder, SampleEncoding,
    dsp::{Plan, Processor},
};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReferenceDecodeReport {
    pub codec: String,
    pub is_lossless: bool,
    pub sample_rate_hz: u32,
    pub channels: u16,
    pub sample_type: String,
    pub valid_bits: u32,
    pub container_bits: u32,
    pub total_frames: Option<u64>,
    pub decoded_frames: u64,
    pub decoded_bytes: u64,
    pub peak_amplitude: f64,
    pub rms_amplitude: f64,
    pub pcm_sha256: String,
    pub dsp_bypass_sha256: String,
    pub dsp_bypass_bit_exact: bool,
}

pub fn encoding_details(encoding: SampleEncoding) -> (&'static str, u32, u32) {
    match encoding {
        SampleEncoding::Int16 => ("signed-int", 16, 16),
        SampleEncoding::Int24Packed => ("signed-int", 24, 24),
        SampleEncoding::Int24In32 => ("signed-int", 24, 32),
        SampleEncoding::Int32 => ("signed-int", 32, 32),
        SampleEncoding::Float32 => ("float", 32, 32),
    }
}

pub fn codec_label_upper(codec: Codec) -> &'static str {
    codec.as_str()
}

/// Decodes a file end-to-end via `LocalDecoder`, hashes canonical PCM bytes, computes
/// peak/RMS amplitude, and verifies `dsp::Processor` unity-bypass produces bit-identical output.
pub fn decode_reference_pcm_sha256(path: &Path) -> Result<ReferenceDecodeReport, DecodeError> {
    let mut decoder = LocalDecoder::open(path, 1)?;
    let codec = decoder.codec();
    let format = decoder.format();
    let total_frames = decoder.total_frames();
    let frame_bytes = format.frame_bytes();
    let channels = usize::from(format.channels()).max(1);
    let encoding = format.encoding();
    let token = decoder.token();

    let mut raw_hasher = Sha256::new();
    let mut dsp_hasher = Sha256::new();
    let mut processor = Processor::new(format, 0, total_frames, Plan::default());
    let mut scratch = Vec::new();
    let mut decoded_bytes = 0u64;
    let mut peak_amp = 0.0f64;
    let mut sum_sq = 0.0f64;
    let mut sample_count = 0u64;

    while let Some(pcm) = decoder.next_pcm(token)? {
        raw_hasher.update(pcm);
        decoded_bytes += pcm.len() as u64;

        for frame in pcm.chunks_exact(frame_bytes) {
            let bps = frame_bytes / channels;
            for ch in 0..channels {
                let s = sample_to_f64(&frame[ch * bps..(ch + 1) * bps], encoding);
                peak_amp = peak_amp.max(s.abs());
                sum_sq += s * s;
                sample_count += 1;
            }
        }

        scratch.clear();
        scratch.extend_from_slice(pcm);
        processor.process(&mut scratch, |_| {});
        dsp_hasher.update(&scratch);
    }

    let pcm_sha256 = hex_upper(&raw_hasher.finalize());
    let dsp_bypass_sha256 = hex_upper(&dsp_hasher.finalize());
    let (sample_type, valid_bits, container_bits) = encoding_details(encoding);
    let rms_amplitude = if sample_count > 0 {
        (sum_sq / sample_count as f64).sqrt()
    } else {
        0.0
    };

    Ok(ReferenceDecodeReport {
        codec: codec.as_str().into(),
        is_lossless: codec.is_lossless(),
        sample_rate_hz: format.sample_rate_hz(),
        channels: format.channels(),
        sample_type: sample_type.into(),
        valid_bits,
        container_bits,
        total_frames,
        decoded_frames: if frame_bytes > 0 {
            decoded_bytes / frame_bytes as u64
        } else {
            0
        },
        decoded_bytes,
        peak_amplitude: peak_amp,
        rms_amplitude,
        dsp_bypass_bit_exact: pcm_sha256 == dsp_bypass_sha256 && processor.bypassed(),
        pcm_sha256,
        dsp_bypass_sha256,
    })
}

/// Computes normalized static waveform peaks `[0.04..1.0]` directly via `LocalDecoder`
/// with zero FFmpeg dependency.
pub fn compute_waveform_peaks(path: &Path, bins: usize) -> Result<Vec<f32>, DecodeError> {
    let never_cancel = AtomicBool::new(false);
    compute_waveform_peaks_cancellable(path, bins, &never_cancel)
}

/// Cancellable pure-Rust static waveform peak computation (`[0.04..1.0]`).
/// Aborts promptly with `Err(DecodeError::Cancelled)` when `cancel` is set on rapid track change.
pub fn compute_waveform_peaks_cancellable(
    path: &Path,
    bins: usize,
    cancel: &AtomicBool,
) -> Result<Vec<f32>, DecodeError> {
    if cancel.load(Ordering::Acquire) {
        return Err(DecodeError::Cancelled);
    }
    let bins = bins.clamp(16, 512);
    let mut decoder = LocalDecoder::open(path, 1)?;
    let format = decoder.format();
    let channels = usize::from(format.channels()).max(1);
    let frame_bytes = format.frame_bytes();
    let token = decoder.token();

    let mut frame_blends: Vec<f32> = Vec::with_capacity(
        decoder
            .total_frames()
            .map(|f| (f as usize / 256).min(131_072))
            .unwrap_or(4096),
    );
    let mut block_peak = 0.0f32;
    let mut block_sq_sum = 0.0f64;
    let mut block_frames = 0usize;
    let mut packets = 0usize;

    while let Some(pcm) = decoder.next_pcm(token)? {
        packets += 1;
        if packets.is_multiple_of(16) && cancel.load(Ordering::Acquire) {
            return Err(DecodeError::Cancelled);
        }
        for frame in pcm.chunks_exact(frame_bytes) {
            let (sample_peak, sample_sq) = frame_peak_and_sq(frame, channels, format.encoding());
            if sample_peak > block_peak {
                block_peak = sample_peak;
            }
            block_sq_sum += sample_sq;
            block_frames += 1;
            if block_frames >= 256 {
                let block_rms = (block_sq_sum / block_frames as f64).sqrt() as f32;
                frame_blends.push(0.62 * block_rms + 0.38 * block_peak);
                block_peak = 0.0;
                block_sq_sum = 0.0;
                block_frames = 0;
            }
        }
    }
    if cancel.load(Ordering::Acquire) {
        return Err(DecodeError::Cancelled);
    }
    if block_frames > 0 {
        let block_rms = (block_sq_sum / block_frames as f64).sqrt() as f32;
        frame_blends.push(0.62 * block_rms + 0.38 * block_peak);
    }
    if frame_blends.is_empty() {
        return Ok(vec![0.04; bins]);
    }
    let global_max = frame_blends.iter().copied().fold(0.0f32, f32::max);
    if global_max <= 1e-5 {
        return Ok(vec![0.04; bins]);
    }
    // Use 98th percentile reference so transient peaks do not crush the whole track contour
    let mut sorted = frame_blends.clone();
    sorted.sort_by(|a, b| a.total_cmp(b));
    let p98_idx = ((sorted.len() - 1) as f32 * 0.98).round() as usize;
    let ref_level = sorted[p98_idx].max(global_max * 0.35).max(1e-5);
    let scale = 1.0 / ref_level;

    let mut out = vec![0.04f32; bins];
    let n = frame_blends.len();
    for (i, slot) in out.iter_mut().enumerate() {
        let start = (i * n) / bins;
        let end = (((i + 1) * n) / bins).max(start + 1).min(n);
        let slice = &frame_blends[start..end];
        let mut slice_max = 0.0f32;
        let mut slice_sum = 0.0f32;
        for &v in slice {
            if v > slice_max {
                slice_max = v;
            }
            slice_sum += v;
        }
        let slice_avg = slice_sum / slice.len() as f32;
        let combined = 0.55 * slice_avg + 0.45 * slice_max;
        let norm = (combined * scale).clamp(0.0, 1.0);
        *slot = if norm <= 1e-4 {
            0.04
        } else {
            (0.06 + 0.94 * norm.powf(0.85)).clamp(0.04, 1.0)
        };
    }
    Ok(out)
}

fn sample_to_f64(slice: &[u8], encoding: SampleEncoding) -> f64 {
    let v = match encoding {
        SampleEncoding::Int16 => f64::from(i16::from_le_bytes([slice[0], slice[1]])) / 32768.0,
        SampleEncoding::Int24Packed => {
            let sign = if slice[2] & 0x80 != 0 { 0xFF } else { 0x00 };
            f64::from(i32::from_le_bytes([slice[0], slice[1], slice[2], sign])) / 8_388_608.0
        }
        SampleEncoding::Int24In32 => {
            f64::from(i32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]) >> 8)
                / 8_388_608.0
        }
        SampleEncoding::Int32 => {
            f64::from(i32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
                / 2_147_483_648.0
        }
        SampleEncoding::Float32 => {
            f64::from(f32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
        }
    };
    if v.is_finite() { v } else { 0.0 }
}

fn frame_peak_and_sq(frame: &[u8], channels: usize, encoding: SampleEncoding) -> (f32, f64) {
    let mut peak = 0.0f32;
    let mut sum_sq = 0.0f64;
    let bps = frame.len() / channels;
    for ch in 0..channels {
        let s = sample_to_f64(&frame[ch * bps..(ch + 1) * bps], encoding);
        let val = s.abs() as f32;
        if val > peak {
            peak = val;
        }
        sum_sq += s * s;
    }
    (peak, sum_sq / channels as f64)
}

fn hex_upper(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn write_wav_pcm16(path: &Path, sample_rate: u32, samples: &[i16]) {
        let data_bytes = (samples.len() * 2) as u32;
        let riff_size = 36 + data_bytes;
        let mut f = std::fs::File::create(path).unwrap();
        f.write_all(b"RIFF").unwrap();
        f.write_all(&riff_size.to_le_bytes()).unwrap();
        f.write_all(b"WAVEfmt ").unwrap();
        f.write_all(&16u32.to_le_bytes()).unwrap();
        f.write_all(&1u16.to_le_bytes()).unwrap(); // PCM
        f.write_all(&1u16.to_le_bytes()).unwrap(); // mono
        f.write_all(&sample_rate.to_le_bytes()).unwrap();
        f.write_all(&(sample_rate * 2).to_le_bytes()).unwrap();
        f.write_all(&2u16.to_le_bytes()).unwrap();
        f.write_all(&16u16.to_le_bytes()).unwrap();
        f.write_all(b"data").unwrap();
        f.write_all(&data_bytes.to_le_bytes()).unwrap();
        for s in samples {
            f.write_all(&s.to_le_bytes()).unwrap();
        }
    }

    #[test]
    fn waveform_preserves_dynamic_contour_and_silence_floor() {
        let dir = std::env::temp_dir();
        let dyn_wav = dir.join("not_waveform_dyn_test.wav");
        let sil_wav = dir.join("not_waveform_sil_test.wav");

        let mut dyn_samples = Vec::with_capacity(44_100);
        for i in 0..44_100 {
            let amp = if i < 22_050 { 0.12 } else { 0.85 };
            let v = (2.0 * std::f64::consts::PI * 440.0 * (i as f64) / 44_100.0).sin() * amp;
            dyn_samples.push((v * 32767.0) as i16);
        }
        write_wav_pcm16(&dyn_wav, 44_100, &dyn_samples);
        write_wav_pcm16(&sil_wav, 44_100, &vec![0i16; 22_050]);

        let peaks = compute_waveform_peaks(&dyn_wav, 64).unwrap();
        assert_eq!(peaks.len(), 64);
        let first_half_avg: f32 = peaks[..28].iter().sum::<f32>() / 28.0;
        let second_half_avg: f32 = peaks[36..].iter().sum::<f32>() / 28.0;
        assert!(
            second_half_avg > first_half_avg * 2.0,
            "expected dynamic contrast: quiet={first_half_avg}, loud={second_half_avg}"
        );

        let sil_peaks = compute_waveform_peaks(&sil_wav, 32).unwrap();
        assert!(sil_peaks.iter().all(|&p| (p - 0.04).abs() < 1e-6));

        let _ = std::fs::remove_file(&dyn_wav);
        let _ = std::fs::remove_file(&sil_wav);
    }
}
