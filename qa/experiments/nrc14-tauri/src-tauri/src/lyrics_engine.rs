use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::{MetadataOptions, MetadataRevision, StandardTagKey};
use symphonia::core::probe::Hint;

const MAX_LYRICS_BYTES: usize = 2 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimedLyricEntry {
    pub time_sec: f64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedLyrics {
    pub track_id: String,
    pub source: &'static str,
    pub format: &'static str,
    pub raw_content: String,
    pub timed_lines: Vec<TimedLyricEntry>,
    pub plain_lines: Vec<String>,
    pub has_custom_lyrics: bool,
    pub sidecar_path: Option<String>,
}

pub fn decode_lyrics_bytes(bytes: &[u8]) -> String {
    let raw = if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        String::from_utf8_lossy(&bytes[3..]).into_owned()
    } else if bytes.starts_with(&[0xFF, 0xFE]) {
        let u16s: Vec<u16> = bytes[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        String::from_utf16_lossy(&u16s)
    } else if bytes.starts_with(&[0xFE, 0xFF]) {
        let u16s: Vec<u16> = bytes[2..]
            .chunks_exact(2)
            .map(|c| u16::from_be_bytes([c[0], c[1]]))
            .collect();
        String::from_utf16_lossy(&u16s)
    } else {
        String::from_utf8_lossy(bytes).into_owned()
    };

    raw.trim_start_matches('\u{FEFF}')
        .replace("\r\n", "\n")
        .replace('\r', "\n")
}

pub fn find_sidecar_lrc(audio_path: &Path) -> Option<PathBuf> {
    let dir = audio_path.parent()?;
    let stem = audio_path.file_stem()?.to_string_lossy().to_lowercase();
    let expected = format!("{stem}.lrc");
    let entries = fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let file_name = entry.file_name().to_string_lossy().to_lowercase();
        if file_name == expected {
            let path = entry.path();
            if let Ok(meta) = fs::metadata(&path)
                && meta.is_file()
                && meta.len() > 0
                && meta.len() <= MAX_LYRICS_BYTES as u64
            {
                return Some(path);
            }
        }
    }
    None
}

fn is_lyrics_tag_key(key: &str) -> bool {
    let k = key.trim();
    k.eq_ignore_ascii_case("LYRICS")
        || k.eq_ignore_ascii_case("UNSYNCEDLYRICS")
        || k.eq_ignore_ascii_case("SYNCEDLYRICS")
        || k.eq_ignore_ascii_case("USLT")
        || k.eq_ignore_ascii_case("SYLT")
        || k.eq_ignore_ascii_case("©lyr")
        || k.eq_ignore_ascii_case("\u{00a9}lyr")
        || k.to_ascii_lowercase().ends_with(":lyrics")
}

fn collect_lyrics_from_revision(rev: &MetadataRevision) -> Option<String> {
    let mut best: Option<String> = None;
    for tag in rev.tags() {
        if tag.std_key == Some(StandardTagKey::Lyrics) || is_lyrics_tag_key(&tag.key) {
            let text = tag.value.to_string();
            let normalized = text
                .trim_start_matches('\u{FEFF}')
                .replace("\r\n", "\n")
                .replace('\r', "\n");
            if !normalized.trim().is_empty() {
                if normalized.len() > MAX_LYRICS_BYTES {
                    return Some(normalized.chars().take(MAX_LYRICS_BYTES).collect());
                }
                if best.as_ref().is_none_or(|b| normalized.len() > b.len()) {
                    best = Some(normalized);
                }
            }
        }
    }
    best
}

pub fn extract_embedded_lyrics(audio_path: &Path) -> Option<String> {
    let file = File::open(audio_path).ok()?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(ext) = audio_path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }
    let mut probed = symphonia::default::get_probe()
        .format(
            &hint,
            mss,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .ok()?;

    if let Some(rev) = probed.format.metadata().current()
        && let Some(found) = collect_lyrics_from_revision(rev)
    {
        return Some(found);
    }
    if let Some(meta) = probed.metadata.get()
        && let Some(rev) = meta.current()
        && let Some(found) = collect_lyrics_from_revision(rev)
    {
        return Some(found);
    }
    None
}

fn parse_lrc_timestamps_prefix(line: &str) -> (Vec<f64>, &str) {
    let mut rest = line.trim();
    let mut times = Vec::new();

    while rest.starts_with('[') {
        let Some(end) = rest.find(']') else {
            break;
        };
        let inside = &rest[1..end];
        if let Some(sec) = parse_single_timestamp(inside) {
            times.push(sec);
            rest = rest[end + 1..].trim_start();
        } else {
            break;
        }
    }
    (times, rest)
}

fn parse_single_timestamp(inside: &str) -> Option<f64> {
    let parts: Vec<&str> = inside.trim().split(':').collect();
    match parts.as_slice() {
        [m_str, s_part] => {
            let mins: f64 = m_str.parse().ok()?;
            let sec = parse_sec_and_frac(s_part)?;
            if mins >= 0.0 && sec >= 0.0 && sec < 60.0 {
                Some(mins * 60.0 + sec)
            } else {
                None
            }
        }
        [h_str, m_str, s_part] => {
            let hrs: f64 = h_str.parse().ok()?;
            let mins: f64 = m_str.parse().ok()?;
            let sec = parse_sec_and_frac(s_part)?;
            if hrs >= 0.0 && mins >= 0.0 && mins < 60.0 && sec >= 0.0 && sec < 60.0 {
                Some(hrs * 3600.0 + mins * 60.0 + sec)
            } else {
                None
            }
        }
        _ => None,
    }
}

fn parse_sec_and_frac(s_part: &str) -> Option<f64> {
    if let Some((sec_s, frac_s)) = s_part.split_once('.') {
        let sec: f64 = sec_s.parse().ok()?;
        let frac = match frac_s.len() {
            0 => 0.0,
            1 => frac_s.parse::<f64>().ok()? / 10.0,
            2 => frac_s.parse::<f64>().ok()? / 100.0,
            _ => frac_s[..3].parse::<f64>().ok()? / 1000.0,
        };
        Some(sec + frac)
    } else if let Some((sec_s, frac_s)) = s_part.split_once(':') {
        let sec: f64 = sec_s.parse().ok()?;
        let frac = match frac_s.len() {
            0 => 0.0,
            1 => frac_s.parse::<f64>().ok()? / 10.0,
            2 => frac_s.parse::<f64>().ok()? / 100.0,
            _ => frac_s[..3].parse::<f64>().ok()? / 1000.0,
        };
        Some(sec + frac)
    } else {
        s_part.parse::<f64>().ok()
    }
}

fn is_lrc_meta_header(trimmed: &str) -> bool {
    if !trimmed.starts_with('[') || !trimmed.ends_with(']') {
        return false;
    }
    let inner = &trimmed[1..trimmed.len() - 1];
    let Some((tag, _)) = inner.split_once(':') else {
        return false;
    };
    matches!(
        tag.trim().to_ascii_lowercase().as_str(),
        "ti" | "ar" | "al" | "au" | "by" | "re" | "ve" | "length" | "tool" | "id" | "la"
    )
}

pub fn parse_lrc_content(raw: &str) -> Vec<TimedLyricEntry> {
    let normalized = raw
        .trim_start_matches('\u{FEFF}')
        .replace("\r\n", "\n")
        .replace('\r', "\n");

    let mut offset_sec: f64 = 0.0;
    let mut entries: Vec<(f64, usize, String)> = Vec::new();
    let mut order = 0usize;

    for raw_line in normalized.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some(inner) = trimmed.strip_prefix('[').and_then(|s| s.strip_suffix(']'))
            && let Some((tag, val)) = inner.split_once(':')
            && tag.trim().eq_ignore_ascii_case("offset")
            && let Ok(ms) = val.trim().parse::<f64>()
        {
            offset_sec = ms / 1000.0;
            continue;
        }
        if is_lrc_meta_header(trimmed) {
            continue;
        }
        let (times, text) = parse_lrc_timestamps_prefix(trimmed);
        if times.is_empty() {
            continue;
        }
        let clean_text = text.trim();
        if clean_text.is_empty() {
            continue;
        }
        for t in times {
            let shifted = (t - offset_sec).max(0.0);
            let rounded = (shifted * 1000.0).round() / 1000.0;
            entries.push((rounded, order, clean_text.to_string()));
            order += 1;
        }
    }

    entries.sort_by(|a, b| {
        a.0.partial_cmp(&b.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.1.cmp(&b.1))
    });

    entries
        .into_iter()
        .map(|(time_sec, _, text)| TimedLyricEntry { time_sec, text })
        .collect()
}

pub fn parse_plain_lines(raw: &str) -> Vec<String> {
    raw.trim_start_matches('\u{FEFF}')
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect()
}

fn file_mtime_ms(path: &Path) -> Option<i64> {
    let meta = fs::metadata(path).ok()?;
    let dur = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    Some(dur.as_millis() as i64)
}

pub fn resolve_track_lyrics(
    db: &Connection,
    track_id: &str,
    audio_path: Option<&Path>,
) -> ResolvedLyrics {
    let sidecar_path = audio_path.and_then(find_sidecar_lrc);
    let sidecar_str = sidecar_path
        .as_ref()
        .map(|p| p.to_string_lossy().to_string());

    let db_row: Option<(Option<String>, Option<String>, Option<String>, Option<i64>)> = db
        .query_row(
            "SELECT custom_content, custom_format, embedded_content, embedded_mtime_ms FROM track_lyrics WHERE track_id = ?1",
            [track_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .optional()
        .ok()
        .flatten();

    // Priority 1: Custom override
    if let Some((Some(custom), Some(fmt), _, _)) = &db_row {
        let clean = custom.trim_start_matches('\u{FEFF}').to_string();
        if fmt == "lrc" {
            let timed = parse_lrc_content(&clean);
            if !timed.is_empty() {
                let plain = timed.iter().map(|l| l.text.clone()).collect();
                return ResolvedLyrics {
                    track_id: track_id.to_string(),
                    source: "custom",
                    format: "lrc",
                    raw_content: clean,
                    timed_lines: timed,
                    plain_lines: plain,
                    has_custom_lyrics: true,
                    sidecar_path: sidecar_str,
                };
            }
        }
        let plain = parse_plain_lines(&clean);
        return ResolvedLyrics {
            track_id: track_id.to_string(),
            source: "custom",
            format: if plain.is_empty() { "none" } else { "txt" },
            raw_content: clean,
            timed_lines: vec![],
            plain_lines: plain,
            has_custom_lyrics: true,
            sidecar_path: sidecar_str,
        };
    }

    // Priority 2: Sidecar .lrc (read fresh from disk so edits/adds/removals take effect immediately)
    if let Some(ref lrc) = sidecar_path
        && let Ok(bytes) = fs::read(lrc)
    {
        let raw = decode_lyrics_bytes(&bytes);
        let timed = parse_lrc_content(&raw);
        if !timed.is_empty() {
            let plain = timed.iter().map(|l| l.text.clone()).collect();
            return ResolvedLyrics {
                track_id: track_id.to_string(),
                source: "sidecar",
                format: "lrc",
                raw_content: raw,
                timed_lines: timed,
                plain_lines: plain,
                has_custom_lyrics: false,
                sidecar_path: sidecar_str,
            };
        }
        let plain = parse_plain_lines(&raw);
        if !plain.is_empty() {
            return ResolvedLyrics {
                track_id: track_id.to_string(),
                source: "sidecar",
                format: "txt",
                raw_content: raw,
                timed_lines: vec![],
                plain_lines: plain,
                has_custom_lyrics: false,
                sidecar_path: sidecar_str,
            };
        }
    }

    // Priority 3: Embedded lyrics (cached in SQLite with mtime invalidation, lazy recovery for prior tracks)
    let mut embedded_opt = db_row.as_ref().and_then(|r| r.2.clone());
    let cached_mtime = db_row.as_ref().and_then(|r| r.3);
    if let Some(path) = audio_path {
        let cur_mtime = file_mtime_ms(path);
        if (embedded_opt.is_none() || cached_mtime != cur_mtime) && path.is_file() {
            let extracted = extract_embedded_lyrics(path);
            let _ = db.execute(
                "INSERT INTO track_lyrics(track_id, embedded_content, embedded_mtime_ms, updated_at)
                 VALUES (?1, ?2, ?3, datetime('now'))
                 ON CONFLICT(track_id) DO UPDATE SET
                   embedded_content = excluded.embedded_content,
                   embedded_mtime_ms = excluded.embedded_mtime_ms,
                   updated_at = excluded.updated_at",
                params![track_id, extracted, cur_mtime],
            );
            embedded_opt = extracted;
        }
    }

    if let Some(raw) = embedded_opt
        && !raw.trim().is_empty()
    {
        let timed = parse_lrc_content(&raw);
        if !timed.is_empty() {
            let plain = timed.iter().map(|l| l.text.clone()).collect();
            return ResolvedLyrics {
                track_id: track_id.to_string(),
                source: "embedded",
                format: "lrc",
                raw_content: raw,
                timed_lines: timed,
                plain_lines: plain,
                has_custom_lyrics: false,
                sidecar_path: sidecar_str,
            };
        }
        let plain = parse_plain_lines(&raw);
        if !plain.is_empty() {
            return ResolvedLyrics {
                track_id: track_id.to_string(),
                source: "embedded",
                format: "txt",
                raw_content: raw,
                timed_lines: vec![],
                plain_lines: plain,
                has_custom_lyrics: false,
                sidecar_path: sidecar_str,
            };
        }
    }

    ResolvedLyrics {
        track_id: track_id.to_string(),
        source: "none",
        format: "none",
        raw_content: String::new(),
        timed_lines: vec![],
        plain_lines: vec![],
        has_custom_lyrics: false,
        sidecar_path: sidecar_str,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_multi_timestamp_offset_and_vietnamese_unicode() {
        let raw = "\u{FEFF}[ti:Bài hát thử]\n[offset:500]\n[00:10.00][00:30.500]Điệp khúc tiếng Việt\n[00:15.25]Dòng hai\n";
        let timed = parse_lrc_content(raw);
        assert_eq!(timed.len(), 3);
        assert!((timed[0].time_sec - 9.5).abs() < 0.001);
        assert_eq!(timed[0].text, "Điệp khúc tiếng Việt");
        assert!((timed[1].time_sec - 14.75).abs() < 0.001);
        assert!((timed[2].time_sec - 30.0).abs() < 0.001);
    }

    #[test]
    fn decodes_utf16_le_and_utf8_bom() {
        let text = "[00:01.00]Xin chào NỐT";
        let mut utf16_le = vec![0xFFu8, 0xFE];
        for u in text.encode_utf16() {
            utf16_le.extend_from_slice(&u.to_le_bytes());
        }
        assert_eq!(decode_lyrics_bytes(&utf16_le), text);
        let mut utf8_bom = vec![0xEFu8, 0xBB, 0xBF];
        utf8_bom.extend_from_slice(text.as_bytes());
        assert_eq!(decode_lyrics_bytes(&utf8_bom), text);
    }

    #[test]
    fn resolves_priority_custom_over_sidecar_over_embedded() {
        let dir = tempfile::tempdir().unwrap();
        let audio = dir.path().join("demo.v2 (live).wav");
        fs::write(&audio, b"RIFF").unwrap();
        let lrc = dir.path().join("demo.v2 (live).LRC");
        fs::write(&lrc, "[00:02.00]Sidecar line\n").unwrap();

        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(
            "CREATE TABLE track_lyrics(
                track_id TEXT PRIMARY KEY,
                custom_content TEXT,
                custom_format TEXT,
                embedded_content TEXT,
                embedded_mtime_ms INTEGER,
                updated_at TEXT NOT NULL
            );",
        )
        .unwrap();

        let res_sidecar = resolve_track_lyrics(&db, "t1", Some(&audio));
        assert_eq!(res_sidecar.source, "sidecar");
        assert_eq!(res_sidecar.format, "lrc");
        assert_eq!(res_sidecar.timed_lines.len(), 1);

        // Removing sidecar falls back to embedded if present
        fs::remove_file(&lrc).unwrap();
        db.execute(
            "INSERT INTO track_lyrics(track_id, embedded_content, embedded_mtime_ms, updated_at) VALUES ('t1', 'Plain embedded\nLine 2', ?1, datetime('now'))",
            [file_mtime_ms(&audio)],
        )
        .unwrap();
        let res_emb = resolve_track_lyrics(&db, "t1", Some(&audio));
        assert_eq!(res_emb.source, "embedded");
        assert_eq!(res_emb.format, "txt");
        assert_eq!(res_emb.plain_lines, vec!["Plain embedded", "Line 2"]);
    }
}
