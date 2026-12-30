use std::{
    collections::{HashMap, VecDeque},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

use not_audio::waveform::compute_waveform_peaks;
use not_storage::{
    connection::StorageDb,
    metadata::extract_track_artwork_bytes,
    repositories::{get_library_summary, get_track_lyrics, query_albums, query_artists},
    search::{LibraryTrackDto, TrackPageQuery, get_track_by_id, query_tracks_page},
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogTrack {
    pub track_id: String,
    pub source_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_key: String,
    pub album_artist: Option<String>,
    pub genre: Option<String>,
    pub year: Option<i64>,
    pub track_number: Option<i64>,
    pub disc_number: Option<i64>,
    pub duration_ms: u64,
    pub codec: String,
    pub container: Option<String>,
    pub sample_rate_hz: u32,
    pub bit_depth: u16,
    pub bitrate_bps: Option<i64>,
    pub channels: u16,
    pub file_path: PathBuf,
    pub availability_state: String,
    pub is_favorite: bool,
    pub artwork_hash: Option<String>,
}

impl CatalogTrack {
    pub fn to_wire_dto(&self) -> serde_json::Value {
        let meta = std::fs::metadata(&self.file_path).ok();
        let file_size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        let mtime_ms = meta
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        serde_json::json!({
            "trackId": self.track_id,
            "id": self.track_id,
            "sourceId": self.source_id,
            "title": self.title,
            "artist": self.artist,
            "album": self.album,
            "albumKey": self.album_key,
            "albumArtist": self.album_artist,
            "genre": self.genre,
            "year": self.year,
            "trackNumber": self.track_number,
            "discNumber": self.disc_number,
            "durationMs": self.duration_ms,
            "codec": self.codec,
            "container": self.container,
            "sampleRateHz": self.sample_rate_hz,
            "bitDepth": self.bit_depth,
            "bitrateBps": self.bitrate_bps,
            "channels": self.channels,
            "fileSizeBytes": file_size_bytes,
            "sourceRevision": format!("{file_size_bytes}:{mtime_ms}"),
            "availabilityState": self.availability_state,
            "isFavorite": self.is_favorite,
            "hasArtwork": true,
            "artworkHash": self.artwork_hash,
            "hasLyrics": true,
            "streamable": self.file_path.exists(),
        })
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogAlbum {
    pub album_key: String,
    pub title: String,
    pub artist: String,
    pub year: Option<i64>,
    pub track_count: usize,
    pub total_duration_ms: u64,
    pub cover_track_id: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogArtist {
    pub name: String,
    pub track_count: usize,
    pub album_count: usize,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogSummary {
    pub total_tracks: usize,
    pub album_count: usize,
    pub artist_count: usize,
    pub lossless_tracks: usize,
    pub hi_res_tracks: usize,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogLyrics {
    pub track_id: String,
    pub format: String,
    pub content: String,
}

pub trait CatalogProvider: Send + Sync {
    fn summary(&self) -> CatalogSummary;
    fn list_tracks(&self, q: Option<&str>, offset: usize, limit: usize) -> (Vec<CatalogTrack>, usize);
    fn get_track(&self, track_id: &str) -> Option<CatalogTrack>;
    fn list_albums(&self, offset: usize, limit: usize) -> (Vec<CatalogAlbum>, usize);
    fn list_artists(&self, offset: usize, limit: usize) -> (Vec<CatalogArtist>, usize);
    fn get_artwork(&self, track_id: &str) -> Option<(Vec<u8>, String)>;
    fn get_artwork_variant(&self, track_id: &str, thumb: bool) -> Option<(Vec<u8>, String, String)> {
        let (bytes, mime) = self.get_artwork(track_id)?;
        let etag = compute_artwork_etag(&bytes, if thumb { "thumb" } else { "full" });
        Some((bytes, mime, etag))
    }
    fn get_lyrics(&self, track_id: &str) -> Option<CatalogLyrics>;
    fn get_waveform(&self, track_id: &str, bins: usize) -> Option<Vec<f32>>;
}

struct BoundedLru<V> {
    cap: usize,
    order: VecDeque<String>,
    map: HashMap<String, V>,
}

impl<V: Clone> BoundedLru<V> {
    fn new(cap: usize) -> Self {
        Self {
            cap: cap.max(1),
            order: VecDeque::new(),
            map: HashMap::new(),
        }
    }

    fn get(&mut self, key: &str) -> Option<V> {
        let val = self.map.get(key).cloned()?;
        if let Some(pos) = self.order.iter().position(|k| k == key) {
            self.order.remove(pos);
        }
        self.order.push_back(key.to_string());
        Some(val)
    }

    fn insert(&mut self, key: String, val: V) {
        if self.map.contains_key(&key) {
            if let Some(pos) = self.order.iter().position(|k| k == &key) {
                self.order.remove(pos);
            }
        } else if self.order.len() >= self.cap {
            if let Some(oldest) = self.order.pop_front() {
                self.map.remove(&oldest);
            }
        }
        self.order.push_back(key.clone());
        self.map.insert(key, val);
    }
}

type CachedArtworkVariant = Option<(Vec<u8>, String, String)>;

fn compute_artwork_etag(bytes: &[u8], suffix: &str) -> String {
    let digest = Sha256::digest(bytes);
    let mut hex = String::with_capacity(24 + 1 + suffix.len());
    for b in &digest[..12] {
        hex.push_str(&format!("{b:02x}"));
    }
    hex.push('-');
    hex.push_str(suffix);
    hex
}

fn downscale_artwork_thumb(bytes: &[u8], mime: &str) -> (Vec<u8>, String) {
    const MAX_THUMB_DIM: u32 = 256;
    if let Ok(img) = image::load_from_memory(bytes) {
        if img.width() <= MAX_THUMB_DIM && img.height() <= MAX_THUMB_DIM {
            return (bytes.to_vec(), mime.to_string());
        }
        let thumb = img.thumbnail(MAX_THUMB_DIM, MAX_THUMB_DIM).to_rgb8();
        let mut out = Vec::new();
        let mut enc = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 82);
        if enc.encode_image(&thumb).is_ok() && !out.is_empty() {
            return (out, "image/jpeg".to_string());
        }
    }
    (bytes.to_vec(), mime.to_string())
}

fn resolve_cached_artwork_variant(
    cache: &Mutex<BoundedLru<CachedArtworkVariant>>,
    track: &CatalogTrack,
    thumb: bool,
) -> CachedArtworkVariant {
    let size_tag = if thumb { "thumb" } else { "full" };
    let identity = track.artwork_hash.as_deref().unwrap_or(&track.track_id);
    let cache_key = format!("{identity}:{size_tag}");
    if let Some(cached) = cache.lock().unwrap().get(&cache_key) {
        return cached;
    }
    let resolved = extract_track_artwork_bytes(&track.file_path).map(|(raw_bytes, raw_mime)| {
        let (bytes, mime) = if thumb {
            downscale_artwork_thumb(&raw_bytes, &raw_mime)
        } else {
            (raw_bytes, raw_mime)
        };
        let etag = compute_artwork_etag(&bytes, size_tag);
        (bytes, mime, etag)
    });
    cache.lock().unwrap().insert(cache_key, resolved.clone());
    resolved
}

pub struct StorageCatalogProvider {
    db: Arc<StorageDb>,
    artwork_cache: Mutex<BoundedLru<CachedArtworkVariant>>,
    waveform_cache: Mutex<BoundedLru<Vec<f32>>>,
}

impl StorageCatalogProvider {
    pub fn new(db: Arc<StorageDb>) -> Self {
        Self {
            db,
            artwork_cache: Mutex::new(BoundedLru::new(256)),
            waveform_cache: Mutex::new(BoundedLru::new(256)),
        }
    }

    fn map_track(dto: LibraryTrackDto) -> CatalogTrack {
        let codec = dto.codec.unwrap_or_else(|| "UNKNOWN".to_string());
        let album_key = format!("{}::{}", dto.album.to_lowercase(), dto.artist.to_lowercase());
        CatalogTrack {
            track_id: dto.id,
            source_id: dto.source_id,
            title: dto.title,
            artist: dto.artist,
            album: dto.album,
            album_key,
            album_artist: dto.album_artist,
            genre: dto.genre,
            year: dto.year,
            track_number: dto.track_number,
            disc_number: dto.disc_number,
            duration_ms: dto.duration_ms.unwrap_or(0).max(0) as u64,
            codec,
            container: dto.container,
            sample_rate_hz: dto.sample_rate_hz.unwrap_or(44_100).max(0) as u32,
            bit_depth: dto.bit_depth.unwrap_or(16).max(0) as u16,
            bitrate_bps: dto.bitrate_bps,
            channels: dto.channels.unwrap_or(2).max(1) as u16,
            file_path: PathBuf::from(dto.original_path),
            availability_state: dto.availability_state,
            is_favorite: dto.is_favorite,
            artwork_hash: dto.artwork_hash,
        }
    }
}

impl CatalogProvider for StorageCatalogProvider {
    fn summary(&self) -> CatalogSummary {
        let s = get_library_summary(&self.db).ok();
        let page = query_tracks_page(
            &self.db,
            &TrackPageQuery {
                source_filter: Some("local".into()),
                limit: Some(5000),
                ..Default::default()
            },
        )
        .ok();
        let mut lossless = 0usize;
        let mut hi_res = 0usize;
        if let Some(p) = &page {
            for t in &p.items {
                let c = t.codec.as_deref().unwrap_or("").to_ascii_uppercase();
                if matches!(c.as_str(), "FLAC" | "ALAC" | "WAV" | "PCM") {
                    lossless += 1;
                }
                if t.sample_rate_hz.unwrap_or(0) > 48_000 || t.bit_depth.unwrap_or(16) > 16 {
                    hi_res += 1;
                }
            }
        }
        CatalogSummary {
            total_tracks: s.as_ref().map(|x| x.available_tracks.max(0) as usize).unwrap_or(0),
            album_count: s.as_ref().map(|x| x.album_count.max(0) as usize).unwrap_or(0),
            artist_count: s.as_ref().map(|x| x.artist_count.max(0) as usize).unwrap_or(0),
            lossless_tracks: lossless,
            hi_res_tracks: hi_res,
        }
    }

    fn list_tracks(&self, q: Option<&str>, offset: usize, limit: usize) -> (Vec<CatalogTrack>, usize) {
        let query = TrackPageQuery {
            search: q.map(str::to_string),
            source_filter: Some("local".into()),
            availability: Some("available".into()),
            offset: Some(offset),
            limit: Some(limit.clamp(1, 200)),
            ..Default::default()
        };
        match query_tracks_page(&self.db, &query) {
            Ok(page) => (
                page.items.into_iter().map(Self::map_track).collect(),
                page.total.max(0) as usize,
            ),
            Err(_) => (Vec::new(), 0),
        }
    }

    fn get_track(&self, track_id: &str) -> Option<CatalogTrack> {
        get_track_by_id(&self.db, track_id)
            .ok()
            .flatten()
            .map(Self::map_track)
    }

    fn list_albums(&self, offset: usize, limit: usize) -> (Vec<CatalogAlbum>, usize) {
        let albums = query_albums(&self.db).unwrap_or_default();
        let total = albums.len();
        let end = (offset + limit.clamp(1, 200)).min(total);
        if offset >= total {
            return (Vec::new(), total);
        }
        let items = albums[offset..end]
            .iter()
            .map(|a| CatalogAlbum {
                album_key: format!("{}::{}", a.name.to_lowercase(), a.artist.to_lowercase()),
                title: a.name.clone(),
                artist: a.artist.clone(),
                year: a.year,
                track_count: a.track_count.max(0) as usize,
                total_duration_ms: a.total_duration_ms.max(0) as u64,
                cover_track_id: None,
            })
            .collect();
        (items, total)
    }

    fn list_artists(&self, offset: usize, limit: usize) -> (Vec<CatalogArtist>, usize) {
        let artists = query_artists(&self.db).unwrap_or_default();
        let total = artists.len();
        let end = (offset + limit.clamp(1, 200)).min(total);
        if offset >= total {
            return (Vec::new(), total);
        }
        let items = artists[offset..end]
            .iter()
            .map(|a| CatalogArtist {
                name: a.name.clone(),
                track_count: a.track_count.max(0) as usize,
                album_count: a.album_count.max(0) as usize,
            })
            .collect();
        (items, total)
    }

    fn get_artwork(&self, track_id: &str) -> Option<(Vec<u8>, String)> {
        self.get_artwork_variant(track_id, false)
            .map(|(bytes, mime, _)| (bytes, mime))
    }

    fn get_artwork_variant(&self, track_id: &str, thumb: bool) -> Option<(Vec<u8>, String, String)> {
        let track = self.get_track(track_id)?;
        resolve_cached_artwork_variant(&self.artwork_cache, &track, thumb)
    }

    fn get_lyrics(&self, track_id: &str) -> Option<CatalogLyrics> {
        let resolved = get_track_lyrics(&self.db, track_id).ok().flatten()?;
        if let Some(custom) = resolved.custom_content.filter(|s| !s.trim().is_empty()) {
            let inferred_fmt = if custom.contains('[') && custom.contains(']') {
                "lrc".to_string()
            } else {
                resolved
                    .custom_format
                    .filter(|f| f == "lrc" || f == "txt")
                    .unwrap_or_else(|| "txt".to_string())
            };
            return Some(CatalogLyrics {
                track_id: resolved.track_id,
                format: inferred_fmt,
                content: custom,
            });
        }
        let embedded = resolved.embedded_content.filter(|s| !s.trim().is_empty())?;
        Some(CatalogLyrics {
            track_id: resolved.track_id,
            format: if embedded.contains('[') && embedded.contains(']') {
                "lrc".to_string()
            } else {
                "txt".to_string()
            },
            content: embedded,
        })
    }

    fn get_waveform(&self, track_id: &str, bins: usize) -> Option<Vec<f32>> {
        let cache_key = format!("{track_id}:{bins}");
        if let Some(cached) = self.waveform_cache.lock().unwrap().get(&cache_key) {
            return Some(cached);
        }
        let track = self.get_track(track_id)?;
        let peaks = compute_waveform_peaks(&track.file_path, bins).ok()?;
        self.waveform_cache.lock().unwrap().insert(cache_key, peaks.clone());
        Some(peaks)
    }
}

pub struct InMemoryCatalogProvider {
    tracks: Mutex<Vec<CatalogTrack>>,
    artwork_cache: Mutex<BoundedLru<CachedArtworkVariant>>,
    waveform_cache: Mutex<BoundedLru<Vec<f32>>>,
}

impl InMemoryCatalogProvider {
    pub fn new(tracks: Vec<CatalogTrack>) -> Self {
        Self {
            tracks: Mutex::new(tracks),
            artwork_cache: Mutex::new(BoundedLru::new(256)),
            waveform_cache: Mutex::new(BoundedLru::new(256)),
        }
    }

    pub fn from_audio_dir(dir: &Path) -> Self {
        let mut tracks = Vec::new();
        if let Ok(entries) = std::fs::read_dir(dir) {
            for (idx, entry) in entries.flatten().enumerate() {
                let path = entry.path();
                if !path.is_file() {
                    continue;
                }
                let ext = path
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|s| s.to_ascii_lowercase())
                    .unwrap_or_default();
                if !matches!(ext.as_str(), "flac" | "alac" | "m4a" | "wav" | "mp3" | "ogg" | "opus") {
                    continue;
                }
                let title = path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("Fixture Track")
                    .to_string();
                let codec = match ext.as_str() {
                    "m4a" => "ALAC".to_string(),
                    other => other.to_ascii_uppercase(),
                };
                let artwork_hash = extract_track_artwork_bytes(&path)
                    .map(|(bytes, _)| compute_artwork_etag(&bytes, "art"));
                tracks.push(CatalogTrack {
                    track_id: format!("m05-fixture-{}", idx + 1),
                    source_id: "local-default".to_string(),
                    title,
                    artist: "NỐT Fixture Artist".to_string(),
                    album: "NỐT M05 Reference".to_string(),
                    album_key: "not-m05-reference".to_string(),
                    album_artist: Some("NỐT Fixture Artist".to_string()),
                    genre: Some("Lossless".to_string()),
                    year: Some(2026),
                    track_number: Some((idx + 1) as i64),
                    disc_number: Some(1),
                    duration_ms: 180_000,
                    codec,
                    container: Some(ext.to_ascii_uppercase()),
                    sample_rate_hz: 44_100,
                    bit_depth: 16,
                    bitrate_bps: None,
                    channels: 2,
                    file_path: path,
                    availability_state: "available".to_string(),
                    is_favorite: false,
                    artwork_hash,
                });
            }
        }
        Self::new(tracks)
    }
}

impl CatalogProvider for InMemoryCatalogProvider {
    fn summary(&self) -> CatalogSummary {
        let guard = self.tracks.lock().unwrap();
        let mut albums = std::collections::HashSet::new();
        let mut artists = std::collections::HashSet::new();
        let mut lossless = 0usize;
        let mut hi_res = 0usize;
        for t in guard.iter() {
            albums.insert(t.album_key.clone());
            artists.insert(t.artist.clone());
            if matches!(t.codec.to_ascii_uppercase().as_str(), "FLAC" | "ALAC" | "WAV" | "PCM") {
                lossless += 1;
            }
            if t.sample_rate_hz > 48_000 || t.bit_depth > 16 {
                hi_res += 1;
            }
        }
        CatalogSummary {
            total_tracks: guard.len(),
            album_count: albums.len(),
            artist_count: artists.len(),
            lossless_tracks: lossless,
            hi_res_tracks: hi_res,
        }
    }

    fn list_tracks(&self, q: Option<&str>, offset: usize, limit: usize) -> (Vec<CatalogTrack>, usize) {
        let guard = self.tracks.lock().unwrap();
        let filtered: Vec<CatalogTrack> = match q.map(str::trim).filter(|s| !s.is_empty()) {
            Some(needle) => {
                let low = needle.to_lowercase();
                guard
                    .iter()
                    .filter(|t| {
                        t.title.to_lowercase().contains(&low)
                            || t.artist.to_lowercase().contains(&low)
                            || t.album.to_lowercase().contains(&low)
                    })
                    .cloned()
                    .collect()
            }
            None => guard.clone(),
        };
        let total = filtered.len();
        let end = (offset + limit.clamp(1, 200)).min(total);
        if offset >= total {
            return (Vec::new(), total);
        }
        (filtered[offset..end].to_vec(), total)
    }

    fn get_track(&self, track_id: &str) -> Option<CatalogTrack> {
        self.tracks
            .lock()
            .unwrap()
            .iter()
            .find(|t| t.track_id == track_id)
            .cloned()
    }

    fn list_albums(&self, offset: usize, limit: usize) -> (Vec<CatalogAlbum>, usize) {
        let guard = self.tracks.lock().unwrap();
        let mut map: HashMap<String, CatalogAlbum> = HashMap::new();
        for t in guard.iter() {
            let e = map.entry(t.album_key.clone()).or_insert_with(|| CatalogAlbum {
                album_key: t.album_key.clone(),
                title: t.album.clone(),
                artist: t.artist.clone(),
                year: t.year,
                track_count: 0,
                total_duration_ms: 0,
                cover_track_id: Some(t.track_id.clone()),
            });
            e.track_count += 1;
            e.total_duration_ms += t.duration_ms;
        }
        let all: Vec<CatalogAlbum> = map.into_values().collect();
        let total = all.len();
        let end = (offset + limit.clamp(1, 200)).min(total);
        if offset >= total {
            return (Vec::new(), total);
        }
        (all[offset..end].to_vec(), total)
    }

    fn list_artists(&self, offset: usize, limit: usize) -> (Vec<CatalogArtist>, usize) {
        let guard = self.tracks.lock().unwrap();
        let mut map: HashMap<String, (usize, std::collections::HashSet<String>)> = HashMap::new();
        for t in guard.iter() {
            let e = map.entry(t.artist.clone()).or_insert_with(|| (0, Default::default()));
            e.0 += 1;
            e.1.insert(t.album_key.clone());
        }
        let all: Vec<CatalogArtist> = map
            .into_iter()
            .map(|(name, (tc, al))| CatalogArtist {
                name,
                track_count: tc,
                album_count: al.len(),
            })
            .collect();
        let total = all.len();
        let end = (offset + limit.clamp(1, 200)).min(total);
        if offset >= total {
            return (Vec::new(), total);
        }
        (all[offset..end].to_vec(), total)
    }

    fn get_artwork(&self, track_id: &str) -> Option<(Vec<u8>, String)> {
        self.get_artwork_variant(track_id, false)
            .map(|(bytes, mime, _)| (bytes, mime))
    }

    fn get_artwork_variant(&self, track_id: &str, thumb: bool) -> Option<(Vec<u8>, String, String)> {
        let track = self.get_track(track_id)?;
        resolve_cached_artwork_variant(&self.artwork_cache, &track, thumb)
    }

    fn get_lyrics(&self, track_id: &str) -> Option<CatalogLyrics> {
        let track = self.get_track(track_id)?;
        Some(CatalogLyrics {
            track_id: track.track_id,
            format: "lrc".to_string(),
            content: format!("[00:00.00] {} — {}", track.title, track.artist),
        })
    }

    fn get_waveform(&self, track_id: &str, bins: usize) -> Option<Vec<f32>> {
        let key = format!("{track_id}:{bins}");
        if let Some(cached) = self.waveform_cache.lock().unwrap().get(&key) {
            return Some(cached);
        }
        let track = self.get_track(track_id)?;
        let peaks = compute_waveform_peaks(&track.file_path, bins).ok()?;
        self.waveform_cache.lock().unwrap().insert(key, peaks.clone());
        Some(peaks)
    }
}
