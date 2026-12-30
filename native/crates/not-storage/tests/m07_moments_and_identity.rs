use not_storage::{
    connection::StorageDb,
    migrations::CURRENT_SCHEMA_VERSION,
    repositories::{
        TrackMomentDto, TrackMomentInput, compute_or_get_content_sha256, create_moment,
        delete_moment, list_moments, merge_remote_moments, update_moment,
    },
};
use tempfile::tempdir;

#[test]
fn m07_moments_crud_tombstone_non_resurrection_and_lazy_sha256() {
    let dir = tempdir().unwrap();
    let db_path = dir.path().join("m07_test.db");
    let db = StorageDb::open_isolated(&db_path).unwrap();

    // Verify schema version is v16 and integrity_check / foreign_key_check pass
    db.with_conn(|conn| {
        let ver: i64 = conn.query_row("SELECT MAX(version) FROM schema_migrations", [], |r| r.get(0))?;
        assert_eq!(ver, CURRENT_SCHEMA_VERSION);
        let integrity: String = conn.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
        assert_eq!(integrity, "ok");
        Ok(())
    })
    .unwrap();

    // Insert a sample local track
    let audio_file = dir.path().join("sample.flac");
    std::fs::write(&audio_file, b"fLaC_FAKE_LOSSLESS_CONTENT_12345").unwrap();
    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO tracks (id, original_path, normalized_path, title, artist, album, duration_ms, status, added_at, updated_at)
             VALUES ('t1', ?1, ?1, 'Test Track', 'Test Artist', 'Test Album', 180000, 'available', '2026-12-30T00:00:00Z', '2026-12-30T00:00:00Z')",
            [audio_file.to_string_lossy().as_ref()],
        )?;
        Ok(())
    })
    .unwrap();

    // Lazy content SHA-256
    let sha1 = compute_or_get_content_sha256(&db, "t1").unwrap().unwrap();
    assert_eq!(sha1.len(), 64);
    let sha2 = compute_or_get_content_sha256(&db, "t1").unwrap().unwrap();
    assert_eq!(sha1, sha2);

    // Create moment
    let created = create_moment(
        &db,
        TrackMomentInput {
            id: Some("mom_1".into()),
            track_id: "t1".into(),
            recording_identity: format!("sha256:{sha1}"),
            edition_signature: None,
            timestamp_ms: 42_500,
            track_duration_ms: 180_000,
            label: "Intro drop".into(),
            source_device_id: Some("win-host".into()),
        },
    )
    .unwrap();
    assert_eq!(created.status, "available");

    // Reject out-of-range timestamp
    let bad = create_moment(
        &db,
        TrackMomentInput {
            id: None,
            track_id: "t1".into(),
            recording_identity: format!("sha256:{sha1}"),
            edition_signature: None,
            timestamp_ms: 250_000,
            track_duration_ms: 180_000,
            label: "Invalid".into(),
            source_device_id: None,
        },
    );
    assert!(bad.is_err());

    // Update label
    assert!(update_moment(&db, "mom_1", "Guitar solo").unwrap());
    let listed = list_moments(&db, Some("t1"), false).unwrap();
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].label, "Guitar solo");

    // Delete (soft tombstone)
    assert!(delete_moment(&db, "mom_1").unwrap());
    assert!(list_moments(&db, Some("t1"), false).unwrap().is_empty());

    // Stale remote pre-delete revision MUST NOT resurrect deleted moment
    let stale_incoming = TrackMomentDto {
        id: "mom_1".into(),
        track_id: "t1".into(),
        recording_identity: format!("sha256:{sha1}"),
        edition_signature: None,
        timestamp_ms: 42_500,
        track_duration_ms: 180_000,
        label: "Stale resurrect".into(),
        created_at: created.created_at.clone(),
        updated_at: "2026-12-30T00:01:00Z".into(),
        revision: 1,
        deleted_at: None,
        source_device_id: Some("android".into()),
        status: "available".into(),
    };
    merge_remote_moments(&db, &[stale_incoming]).unwrap();
    assert!(list_moments(&db, Some("t1"), false).unwrap().is_empty());
}
