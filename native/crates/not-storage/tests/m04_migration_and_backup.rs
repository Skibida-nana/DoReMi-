use std::{
    fs,
    path::{Path, PathBuf},
};

use not_storage::{
    backup::{create_isolated_backup, restore_backup_to_isolated_profile, verify_backup_dir},
    connection::StorageDb,
    guard::assert_storage_path_isolated,
    migration_service::migrate_database_to_isolated_target,
    migrations::run_migrations,
    repositories::{
        create_playlist, get_library_summary, list_favorite_track_ids, list_playlists,
        list_recent_history, record_listening_session, ListeningSessionInput,
    },
    session::{SessionLoadResult, SessionSnapshotDto, SessionStore},
    queue::QueueAuthority,
};
use rusqlite::Connection;
use tempfile::tempdir;

fn m00_backup_db() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../backups/m00-consistent-backup-20261226/library.db")
        .canonicalize()
        .expect("M00 consistent backup library.db must exist")
}

#[test]
fn isolation_guard_blocks_production_paths_and_traversal() {
    let appdata = std::env::var("APPDATA").unwrap_or_else(|_| r"C:\Users\Admin\AppData\Roaming".into());
    let prod = PathBuf::from(&appdata).join("Lossless Player").join("library.db");
    assert!(assert_storage_path_isolated(&prod).is_err());

    let traversal = PathBuf::from(&appdata)
        .join("NOT-2.0-M04")
        .join("..")
        .join("Lossless Player")
        .join("library.db");
    assert!(assert_storage_path_isolated(&traversal).is_err());

    let stable = PathBuf::from(r"G:\Source code DoReMi\release\v1.2.0\win-unpacked\NOT.exe");
    assert!(assert_storage_path_isolated(&stable).is_err());
}

#[test]
fn migrates_real_m00_v13_clone_with_100pct_logical_parity_and_idempotency() {
    let src = m00_backup_db();
    let dir = tempdir().unwrap();
    let target = dir.path().join("db").join("library.db");
    let backup = dir.path().join("backup");

    let rep = migrate_database_to_isolated_target(&src, &target, &backup)
        .expect("migrate M00 v13 clone");
    assert!(rep.source_untouched);
    assert_eq!(rep.source_schema_version, 13);
    assert_eq!(rep.target_schema_version, not_storage::migrations::CURRENT_SCHEMA_VERSION);
    assert!(rep.integrity_ok);
    assert_eq!(rep.foreign_key_violations, 0);
    assert!(rep.track_ids_exact);
    assert!(rep.playlist_ids_exact);
    assert!(rep.playlist_order_exact);
    assert!(rep.favorites_exact);
    assert!(rep.table_parity.iter().all(|t| t.exact_match));

    let db = StorageDb::open_isolated(&target).expect("reopen idempotently");
    let summary = get_library_summary(&db).expect("summary");
    assert_eq!(summary.total_tracks, 882);
    assert_eq!(summary.playlist_count, 5);
    assert_eq!(summary.favorite_count, 3);
    assert_eq!(summary.history_count, 1129);
    assert_eq!(summary.schema_version, not_storage::migrations::CURRENT_SCHEMA_VERSION);
}

#[test]
fn migrates_v14_additive_and_mixed_remote_playlists_and_backup_restores_cleanly() {
    let src = m00_backup_db();
    let dir = tempdir().unwrap();

    // Create an isolated v14 source fixture with a mixed remote playlist preference
    let v14_src = dir.path().join("v14-source.db");
    fs::copy(&src, &v14_src).unwrap();
    {
        let conn = Connection::open(&v14_src).unwrap();
        conn.execute_batch(
            "ALTER TABLE connect_authorized_devices ADD COLUMN client_installation_id TEXT;
             INSERT INTO schema_migrations (version, name, applied_at)
             VALUES (14, '014_connect_installation_identity', '2026-12-26T14:33:01Z');
             INSERT OR REPLACE INTO app_preferences (key, value_json, updated_at)
             VALUES ('uxr.remote_playlist_tracks.v1', '[{\"entryId\":\"r1\",\"playlistId\":\"pl-1\",\"trackId\":\"remote::host1::t99\",\"position\":99,\"addedAt\":\"2026-12-26T15:00:00Z\"}]', '2026-12-26T15:00:00Z');",
        )
        .unwrap();
    }

    let target = dir.path().join("m04").join("library.db");
    let mig_backup = dir.path().join("mig-backup");
    let rep = migrate_database_to_isolated_target(&v14_src, &target, &mig_backup)
        .expect("migrate v14 clone");
    assert_eq!(rep.source_schema_version, 14);
    assert_eq!(rep.target_schema_version, not_storage::migrations::CURRENT_SCHEMA_VERSION);
    assert!(rep.source_untouched);

    // Create full backup + session sidecar and restore into a third isolated profile
    let db = StorageDb::open_isolated(&target).unwrap();
    let new_pl = create_playlist(&db, "M04 Backup Test", Some("Desc")).unwrap();
    record_listening_session(
        &db,
        &ListeningSessionInput {
            id: "sess-m04-1".into(),
            track_id: "track-1".into(),
            track_title: "Test Track".into(),
            artist: Some("Artist".into()),
            album: Some("Album".into()),
            duration_ms: Some(120_000),
            started_at_ms: 1_900_000_000_000,
            ended_at_ms: 1_900_000_060_000,
            listened_ms: 60_000,
            qualified_play: true,
            source_type: Some("local".into()),
        },
    )
    .unwrap();

    let data_dir = dir.path().join("m04-data");
    let mut sess = SessionStore::new(&data_dir).unwrap();
    let q = QueueAuthority::new().snapshot();
    sess.save(SessionSnapshotDto {
        version: 1,
        sequence: 1,
        saved_at_ms: 1_700_000_060_000,
        position_seconds: 42.5,
        duration_seconds: 120.0,
        volume: 0.85,
        muted: false,
        queue: q,
    })
    .unwrap();

    let full_backup = dir.path().join("full-backup");
    let manifest = create_isolated_backup(&db, &data_dir, &full_backup, "2.0.0-m04").unwrap();
    assert_eq!(manifest.files.len(), 2);
    verify_backup_dir(&full_backup).unwrap();

    let restored_db_path = dir.path().join("restored").join("library.db");
    let restored_data_dir = dir.path().join("restored-data");
    restore_backup_to_isolated_profile(&full_backup, &restored_db_path, &restored_data_dir)
        .expect("restore backup cleanly");

    let r_db = StorageDb::open_isolated(&restored_db_path).unwrap();
    let pls = list_playlists(&r_db).unwrap();
    assert!(pls.iter().any(|p| p.id == new_pl.id && p.name == "M04 Backup Test"));
    assert_eq!(list_favorite_track_ids(&r_db).unwrap().len(), 3);
    assert!(list_recent_history(&r_db, 5).unwrap().iter().any(|h| h.id == "sess-m04-1"));

    let mut r_sess = SessionStore::new(&restored_data_dir).unwrap();
    assert!(matches!(r_sess.load(), SessionLoadResult::Ok { .. }));
}

#[test]
fn failure_injection_rejects_corrupt_db_future_schema_tampered_backup_and_tx_rollback() {
    let dir = tempdir().unwrap();

    // 1. Corrupt DB
    let corrupt = dir.path().join("corrupt.db");
    fs::write(&corrupt, b"NOT_SQLITE_CORRUPT_HEADER").unwrap();
    assert!(
        migrate_database_to_isolated_target(&corrupt, &dir.path().join("t.db"), &dir.path().join("b"))
            .is_err()
    );

    // 2. Future schema DB
    let future = dir.path().join("future.db");
    {
        let mut conn = Connection::open(&future).unwrap();
        run_migrations(&mut conn).unwrap();
        conn.execute(
            "INSERT INTO schema_migrations (version, name, applied_at) VALUES (99, 'future', '2027-01-01T00:00:00Z')",
            [],
        )
        .unwrap();
        assert!(run_migrations(&mut conn).is_err());
    }

    // 3. Interrupted transaction rollback (FK violation) leaves 0 partial rows
    let clean_db_path = dir.path().join("clean.db");
    let db = StorageDb::open_isolated(&clean_db_path).unwrap();
    db.with_conn(|conn| {
        let tx = conn.transaction().unwrap();
        tx.execute(
            "INSERT INTO playlists (id, name, created_at, updated_at) VALUES ('rb-pl', 'Rollback', '2026-12-27T00:00:00Z', '2026-12-27T00:00:00Z')",
            [],
        )
        .unwrap();
        let bad = tx.execute(
            "INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at) VALUES ('rb-pt', 'rb-pl', 'missing-track', 0, '2026-12-27T00:00:00Z')",
            [],
        );
        assert!(bad.is_err());
        Ok(())
    })
    .unwrap();
    assert!(list_playlists(&db).unwrap().is_empty());

    // 4. Tampered backup checksum rejected
    let bk_dir = dir.path().join("bk-tamper");
    create_isolated_backup(&db, dir.path(), &bk_dir, "2.0.0-m04").unwrap();
    fs::write(bk_dir.join("library.db"), b"TAMPERED").unwrap();
    assert!(verify_backup_dir(&bk_dir).is_err());
}
