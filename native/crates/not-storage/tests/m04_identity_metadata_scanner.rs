use std::{
    fs,
    path::{Path, PathBuf},
    sync::atomic::AtomicBool,
};

use not_storage::{
    connection::StorageDb,
    identity::{ensure_track_content_hash, find_exact_copies, relink_track, resolve_track_source},
    metadata::extract_track_metadata,
    repositories::{MetadataOverrideInput, update_metadata_override},
    scanner::{add_library_root, remove_tracks_from_library, scan_library_root},
    search::{TrackPageQuery, query_tracks_page},
};
use tempfile::tempdir;

fn codec_fixtures_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../qa/fixtures/not-2.0-m03-codecs")
        .canonicalize()
        .expect("M03 codec fixtures dir must exist")
}

fn m02_fixtures_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../qa/fixtures/not-2.0-m02-audio")
        .canonicalize()
        .expect("M02 audio fixtures dir must exist")
}

#[test]
fn metadata_parser_supports_all_7_protected_codecs_and_rejects_corrupt() {
    let m02 = m02_fixtures_dir();
    let m03 = codec_fixtures_dir();
    let cache = tempdir().unwrap();

    for f in [
        m02.join("fixture-flac-16-44100.flac"),
        m02.join("fixture-alac-16-44100.m4a"),
        m02.join("fixture-wav-16-44100.wav"),
        m03.join("mp3-cbr320-44100-stereo.mp3"),
        m03.join("aac-lc-256k-44100-stereo.m4a"),
        m03.join("vorbis-q6-44100-stereo.ogg"),
        m03.join("opus-128k-48000-stereo.opus"),
    ] {
        assert!(f.exists(), "missing fixture {}", f.display());
        let meta = extract_track_metadata(&f, Some(cache.path()))
            .unwrap_or_else(|e| panic!("failed to parse {}: {e}", f.display()));
        assert!(meta.sample_rate_hz.unwrap_or(0) > 0);
        assert!(meta.channels.unwrap_or(0) > 0);
    }

    assert!(extract_track_metadata(&m02.join("fixture-corrupt-invalid.flac"), None).is_err());
}

#[test]
fn scanner_identity_relink_exact_copy_override_and_offline_root() {
    let dir = tempdir().unwrap();
    let music_dir = dir.path().join("music");
    let copy_dir = dir.path().join("music_copy");
    fs::create_dir_all(&music_dir).unwrap();
    fs::create_dir_all(&copy_dir).unwrap();

    let src_flac = m02_fixtures_dir().join("fixture-flac-16-44100.flac");
    let src_wav = m02_fixtures_dir().join("fixture-wav-16-44100.wav");
    let track_a = music_dir.join("Đen Vâu - Bài Ca Đĩa Than.flac");
    let track_a_copy = copy_dir.join("Đen Vâu - Bài Ca Đĩa Than (Copy).flac");
    let track_b_diff = copy_dir.join("Đen Vâu - Bài Ca Đĩa Than (Remaster).wav");
    fs::copy(&src_flac, &track_a).unwrap();
    fs::copy(&src_flac, &track_a_copy).unwrap();
    fs::copy(&src_wav, &track_b_diff).unwrap();

    let db = StorageDb::open_isolated(&dir.path().join("db").join("library.db")).unwrap();
    let root1 = add_library_root(&db, &music_dir).unwrap();
    let root2 = add_library_root(&db, &copy_dir).unwrap();
    let cancel = AtomicBool::new(false);

    let s1 = scan_library_root(&db, &root1.id, None, &cancel, |_| {}).unwrap();
    let s2 = scan_library_root(&db, &root2.id, None, &cancel, |_| {}).unwrap();
    assert_eq!(s1.added_count, 1);
    assert_eq!(s2.added_count, 2);

    // Incremental scan skips unchanged files
    let s1_again = scan_library_root(&db, &root1.id, None, &cancel, |_| {}).unwrap();
    assert_eq!(s1_again.added_count, 0);
    assert_eq!(s1_again.updated_count, 0);
    assert_eq!(s1_again.skipped_count, 1);

    let page = query_tracks_page(&db, &TrackPageQuery::default()).unwrap();
    assert_eq!(page.total, 3);
    let id_a = page.items.iter().find(|t| t.original_path.ends_with("Đen Vâu - Bài Ca Đĩa Than.flac")).unwrap().id.clone();
    let id_a_copy = page.items.iter().find(|t| t.original_path.contains("(Copy)")).unwrap().id.clone();
    let id_b_diff = page.items.iter().find(|t| t.original_path.contains("(Remaster)")).unwrap().id.clone();

    // Content hash identifies exact byte copy while keeping different master distinct
    let h_a = ensure_track_content_hash(&db, &id_a, &cancel).unwrap();
    let h_copy = ensure_track_content_hash(&db, &id_a_copy, &cancel).unwrap();
    let h_diff = ensure_track_content_hash(&db, &id_b_diff, &cancel).unwrap();
    assert_eq!(h_a, h_copy);
    assert_ne!(h_a, h_diff);
    assert_eq!(find_exact_copies(&db, &id_a).unwrap(), vec![id_a_copy.clone()]);

    // User metadata override survives rescan
    update_metadata_override(
        &db,
        &id_a,
        &MetadataOverrideInput {
            title_override: Some("Bản Gốc Tuyển Chọn".into()),
            artist_override: Some("Đen Vâu".into()),
            album_override: None,
            genre_override: None,
            year_override: None,
            album_artist_override: None,
            track_number_override: None,
            disc_number_override: None,
        },
    )
    .unwrap();
    let _ = scan_library_root(&db, &root1.id, None, &cancel, |_| {}).unwrap();
    let after_rescan = query_tracks_page(
        &db,
        &TrackPageQuery {
            search: Some("ban goc tuyen chon".into()),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(after_rescan.total, 1);
    assert_eq!(after_rescan.items[0].id, id_a);

    // Rename + Relink preserves stable Track ID
    let moved_a = music_dir.join("Moved_Track.flac");
    fs::rename(&track_a, &moved_a).unwrap();
    relink_track(&db, &id_a, &moved_a).unwrap();
    let resolved = resolve_track_source(&db, &id_a).unwrap();
    assert_eq!(resolved.availability, "available");
    assert_eq!(resolved.local_path.as_deref(), Some(moved_a.to_str().unwrap()));

    // Remove from library records exclusion and NEVER deletes original file on disk
    assert_eq!(remove_tracks_from_library(&db, &[id_b_diff]).unwrap(), 1);
    assert!(track_b_diff.exists(), "Original audio file MUST NOT be deleted");
    let s2_after_remove = scan_library_root(&db, &root2.id, None, &cancel, |_| {}).unwrap();
    assert_eq!(s2_after_remove.added_count, 0);

    // Offline / unplugged root preserves existing tracks
    fs::remove_dir_all(&music_dir).unwrap();
    let s1_offline = scan_library_root(&db, &root1.id, None, &cancel, |_| {}).unwrap();
    assert!(s1_offline.source_unavailable);
    let check_still_present = query_tracks_page(&db, &TrackPageQuery::default()).unwrap();
    assert!(check_still_present.items.iter().any(|t| t.id == id_a));
}
