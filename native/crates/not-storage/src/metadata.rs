use std::{
    fs,
    path::Path,
};

use lofty::{
    file::{AudioFile, TaggedFileExt},
    probe::Probe,
    tag::{Accessor, ItemKey},
};
use not_audio::{Codec, LocalDecoder, SampleEncoding};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::guard::StorageError;

const MAX_EMBEDDED_ARTWORK_BYTES: usize = 8 * 1024 * 1024;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedMetadata {
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub album_artist: Option<String>,
    pub genre: Option<String>,
    pub year: Option<i64>,
    pub track_number: Option<i64>,
    pub track_total: Option<i64>,
    pub disc_number: Option<i64>,
    pub disc_total: Option<i64>,
    pub composer: Option<String>,
    pub lyricist: Option<String>,
    pub comment: Option<String>,
    pub duration_ms: Option<i64>,
    pub codec: String,
    pub container: String,
    pub sample_rate_hz: Option<i64>,
    pub bit_depth: Option<i64>,
    pub bitrate_bps: Option<i64>,
    pub channels: Option<i64>,
    pub replaygain_track_gain_db: Option<f64>,
    pub replaygain_album_gain_db: Option<f64>,
    pub replaygain_track_peak: Option<f64>,
    pub replaygain_album_peak: Option<f64>,
    pub embedded_lyrics: Option<String>,
    pub artwork_cache_file: Option<String>,
    pub artwork_mime: Option<String>,
    pub artwork_hash: Option<String>,
}

fn parse_rg_db(raw: Option<&str>) -> Option<f64> {
    let s = raw?.trim();
    let num = s.strip_suffix("dB").or_else(|| s.strip_suffix("db")).unwrap_or(s).trim();
    num.parse::<f64>().ok().filter(|v| v.is_finite())
}

fn parse_rg_peak(raw: Option<&str>) -> Option<f64> {
    let v = raw?.trim().parse::<f64>().ok()?;
    if v.is_finite() && v >= 0.0 {
        Some(v)
    } else {
        None
    }
}

fn clean_opt(s: Option<&str>) -> Option<String> {
    s.map(str::trim)
        .filter(|v| !v.is_empty())
        .map(ToString::to_string)
}

pub fn extract_embedded_lyrics_only(path: &Path) -> Option<String> {
    let tagged = Probe::open(path).ok()?.read().ok()?;
    if let Some(tag) = tagged.primary_tag()
        && let Some(lyr) = clean_opt(tag.get_string(&ItemKey::Lyrics))
    {
        return Some(lyr);
    }
    for tag in tagged.tags() {
        if let Some(lyr) = clean_opt(tag.get_string(&ItemKey::Lyrics)) {
            return Some(lyr);
        }
    }
    None
}

fn codec_name(c: Codec) -> &'static str {
    match c {
        Codec::Flac => "FLAC",
        Codec::Alac => "ALAC",
        Codec::WavPcm => "WAV",
        Codec::Mp3 => "MP3",
        Codec::Aac => "AAC",
        Codec::Vorbis => "Vorbis",
        Codec::Opus => "Opus",
    }
}

fn bit_depth_from_enc(enc: SampleEncoding) -> i64 {
    match enc {
        SampleEncoding::Int16 => 16,
        SampleEncoding::Int24Packed | SampleEncoding::Int24In32 => 24,
        SampleEncoding::Int32 | SampleEncoding::Float32 => 32,
    }
}

/// Extracts metadata via pure-Rust `lofty` + `not-audio::LocalDecoder` fallback.
/// Never writes back to original audio files; invalid artwork falls back gracefully.
pub fn extract_track_metadata(
    path: &Path,
    artwork_cache_dir: Option<&Path>,
) -> Result<ExtractedMetadata, StorageError> {
    let filename_stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("Unknown Track")
        .to_string();
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_uppercase())
        .unwrap_or_else(|| "AUDIO".into());

    let tagged_opt = Probe::open(path).ok().and_then(|p| p.read().ok());
    let decoder_info = LocalDecoder::open(path, 0).ok().map(|dec| {
        let fmt = dec.format();
        let total_frames = dec.total_frames();
        let dur_ms = total_frames.map(|f| ((f as f64 / fmt.sample_rate_hz() as f64) * 1000.0).round() as i64);
        (
            codec_name(dec.codec()).to_string(),
            fmt.sample_rate_hz() as i64,
            bit_depth_from_enc(fmt.encoding()),
            fmt.channels() as i64,
            dur_ms,
        )
    });

    if tagged_opt.is_none() && decoder_info.is_none() {
        return Err(StorageError::InvalidInput(format!(
            "UNSUPPORTED_OR_CORRUPT_AUDIO: {}",
            path.display()
        )));
    }

    let mut meta = ExtractedMetadata {
        title: filename_stem,
        artist: "Unknown Artist".into(),
        album: None,
        album_artist: None,
        genre: None,
        year: None,
        track_number: None,
        track_total: None,
        disc_number: None,
        disc_total: None,
        composer: None,
        lyricist: None,
        comment: None,
        duration_ms: decoder_info.as_ref().and_then(|d| d.4),
        codec: decoder_info.as_ref().map(|d| d.0.clone()).unwrap_or_else(|| ext.clone()),
        container: ext,
        sample_rate_hz: decoder_info.as_ref().map(|d| d.1),
        bit_depth: decoder_info.as_ref().map(|d| d.2),
        bitrate_bps: None,
        channels: decoder_info.as_ref().map(|d| d.3),
        replaygain_track_gain_db: None,
        replaygain_album_gain_db: None,
        replaygain_track_peak: None,
        replaygain_album_peak: None,
        embedded_lyrics: None,
        artwork_cache_file: None,
        artwork_mime: None,
        artwork_hash: None,
    };

    if let Some(tagged) = tagged_opt {
        let props = tagged.properties();
        if meta.duration_ms.is_none() || props.duration().as_millis() > 0 {
            let ms = props.duration().as_millis() as i64;
            if ms > 0 {
                meta.duration_ms = Some(ms);
            }
        }
        if meta.sample_rate_hz.is_none() {
            meta.sample_rate_hz = props.sample_rate().map(i64::from);
        }
        if meta.bit_depth.is_none() {
            meta.bit_depth = props.bit_depth().map(i64::from);
        }
        if meta.channels.is_none() {
            meta.channels = props.channels().map(i64::from);
        }
        meta.bitrate_bps = props
            .audio_bitrate()
            .or_else(|| props.overall_bitrate())
            .map(|kbps| i64::from(kbps) * 1000);

        if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
            if let Some(t) = clean_opt(tag.title().as_deref()) {
                meta.title = t;
            }
            if let Some(a) = clean_opt(tag.artist().as_deref()) {
                meta.artist = a;
            }
            meta.album = clean_opt(tag.album().as_deref());
            meta.genre = clean_opt(tag.genre().as_deref());
            meta.year = tag.year().map(i64::from);
            meta.track_number = tag.track().map(i64::from);
            meta.track_total = tag.track_total().map(i64::from);
            meta.disc_number = tag.disk().map(i64::from);
            meta.disc_total = tag.disk_total().map(i64::from);
            meta.album_artist = clean_opt(tag.get_string(&ItemKey::AlbumArtist));
            meta.composer = clean_opt(tag.get_string(&ItemKey::Composer));
            meta.lyricist = clean_opt(tag.get_string(&ItemKey::Lyricist));
            meta.comment = clean_opt(tag.comment().as_deref());
            meta.embedded_lyrics = clean_opt(tag.get_string(&ItemKey::Lyrics));
            meta.replaygain_track_gain_db = parse_rg_db(tag.get_string(&ItemKey::ReplayGainTrackGain));
            meta.replaygain_album_gain_db = parse_rg_db(tag.get_string(&ItemKey::ReplayGainAlbumGain));
            meta.replaygain_track_peak = parse_rg_peak(tag.get_string(&ItemKey::ReplayGainTrackPeak));
            meta.replaygain_album_peak = parse_rg_peak(tag.get_string(&ItemKey::ReplayGainAlbumPeak));

            if let Some(cache_dir) = artwork_cache_dir
                && let Some(pic) = tag.pictures().first()
                && !pic.data().is_empty()
                && pic.data().len() <= MAX_EMBEDDED_ARTWORK_BYTES
            {
                let mime = pic
                    .mime_type()
                    .map(|m| m.as_str().to_string())
                    .unwrap_or_else(|| "image/jpeg".into());
                let ext = if mime.contains("png") { "png" } else { "jpg" };
                let mut h = Sha256::new();
                h.update(pic.data());
                let hash = format!("{:x}", h.finalize());
                let file_name = format!("{}.{}", &hash[..16], ext);
                if fs::create_dir_all(cache_dir).is_ok() {
                    let target = cache_dir.join(&file_name);
                    if target.exists() || fs::write(&target, pic.data()).is_ok() {
                        meta.artwork_cache_file = Some(file_name);
                        meta.artwork_mime = Some(mime);
                        meta.artwork_hash = Some(hash);
                    }
                }
            }
        }
    }

    Ok(meta)
}

/// Extracts bounded (`<= 8 MiB`) embedded or folder artwork bytes + MIME type on demand.
pub fn extract_track_artwork_bytes(path: &Path) -> Option<(Vec<u8>, String)> {
    if let Ok(tagged) = lofty::read_from_path(path)
        && let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag())
        && let Some(pic) = tag.pictures().first()
        && !pic.data().is_empty()
        && pic.data().len() <= MAX_EMBEDDED_ARTWORK_BYTES
    {
        let mime = pic
            .mime_type()
            .map(|m| m.as_str().to_string())
            .unwrap_or_else(|| "image/jpeg".into());
        return Some((pic.data().to_vec(), mime));
    }

    let parent = path.parent()?;
    for stem in ["cover", "folder", "front", "Cover", "Folder", "Front"] {
        for (ext, mime) in [
            ("jpg", "image/jpeg"),
            ("jpeg", "image/jpeg"),
            ("png", "image/png"),
            ("webp", "image/webp"),
        ] {
            let candidate = parent.join(format!("{stem}.{ext}"));
            if let Ok(meta) = fs::metadata(&candidate)
                && meta.is_file()
                && meta.len() > 0
                && meta.len() as usize <= MAX_EMBEDDED_ARTWORK_BYTES
                && let Ok(bytes) = fs::read(&candidate)
            {
                return Some((bytes, mime.to_string()));
            }
        }
    }
    None
}
