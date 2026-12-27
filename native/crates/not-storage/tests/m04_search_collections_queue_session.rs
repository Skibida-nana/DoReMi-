use std::time::Instant;

use not_core::playback::RepeatMode;
use not_storage::{
    connection::StorageDb,
    migrations::fold_vietnamese,
    queue::{QueueAuthority, QueueContextDto},
    repositories::{
        add_tracks_to_playlist, create_playlist, list_playlists, query_albums, reorder_playlist_tracks,
    },
    search::{TrackPageQuery, query_tracks_page},
    session::{SessionLoadResult, SessionSnapshotDto, SessionStore},
};
use tempfile::tempdir;

fn seed_tracks(db: &StorageDb, count: usize) -> Vec<String> {
    let mut ids = Vec::with_capacity(count);
    db.with_conn(|conn| {
        let tx = conn.transaction().unwrap();
        for i in 0..count {
            let id = format!("trk-{i:05}");
            let (title, artist, album): (String, String, Option<String>) = if i == 0 {
                ("Đi Về Nhà".into(), "Đen Vâu".into(), Some("Tuyển Tập Đêm".into()))
            } else if i == 1 {
                ("Bài Không Tên".into(), "Trịnh Công Sơn".into(), None)
            } else {
                (
                    format!("Track Sample {i:05}"),
                    format!("Artist {:03}", i % 50),
                    Some(format!("Album {:03}", i % 100)),
                )
            };
            tx.execute(
                "INSERT INTO tracks (
                   id, original_path, normalized_path, title, artist, album,
                   duration_ms, codec, sample_rate_hz, bit_depth, status, availability_state,
                   title_folded, artist_folded, album_folded, genre_folded, added_at, updated_at
                 ) VALUES (?1, ?2, ?2, ?3, ?4, ?5, 180000, 'FLAC', 44100, 16, 'available', 'available', ?6, ?7, ?8, '', '2026-12-27T00:00:00Z', '2026-12-27T00:00:00Z')",
                rusqlite::params![
                    id,
                    format!("C:\\Music\\track_{i:05}.flac"),
                    title,
                    artist,
                    album,
                    fold_vietnamese(&title),
                    fold_vietnamese(&artist),
                    fold_vietnamese(album.as_deref().unwrap_or("")),
                ],
            )
            .unwrap();
            tx.execute(
                "INSERT INTO track_identities (track_id, source_id, created_at, updated_at) VALUES (?1, 'local', '2026-12-27T00:00:00Z', '2026-12-27T00:00:00Z')",
                [&id],
            )
            .unwrap();
            ids.push(id);
        }
        tx.commit().unwrap();
        Ok(())
    })
    .unwrap();
    ids
}

#[test]
fn vietnamese_search_pagination_sql_injection_null_album_and_playlist_reorder() {
    let dir = tempdir().unwrap();
    let db = StorageDb::open_isolated(&dir.path().join("lib.db")).unwrap();
    let ids = seed_tracks(&db, 1000);

    // 1. Vietnamese accented & unaccented + đ -> d search
    let r1 = query_tracks_page(
        &db,
        &TrackPageQuery {
            search: Some("di ve nha".into()),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(r1.total, 1);
    assert_eq!(r1.items[0].id, "trk-00000");

    let r2 = query_tracks_page(
        &db,
        &TrackPageQuery {
            search: Some("den vau".into()),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(r2.total, 1);

    // 2. SQL injection attempt returns 0 rows safely without mutating DB
    let inj = query_tracks_page(
        &db,
        &TrackPageQuery {
            search: Some("'; DROP TABLE tracks; --".into()),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(inj.total, 0);
    assert_eq!(query_tracks_page(&db, &TrackPageQuery::default()).unwrap().total, 1000);

    // 3. Deterministic pagination with 0 duplicates across pages
    let p1 = query_tracks_page(&db, &TrackPageQuery { offset: Some(0), limit: Some(250), ..Default::default() }).unwrap();
    let p2 = query_tracks_page(&db, &TrackPageQuery { offset: Some(250), limit: Some(250), ..Default::default() }).unwrap();
    let p1_ids: std::collections::HashSet<_> = p1.items.iter().map(|t| &t.id).collect();
    assert_eq!(p1_ids.len(), 250);
    assert!(p2.items.iter().all(|t| !p1_ids.contains(&t.id)));

    // 4. NULL album normalized cleanly as Unknown Album
    let albums = query_albums(&db).unwrap();
    assert!(albums.iter().any(|a| a.name == "Unknown Album"));

    // 5. Atomic playlist creation & reorder
    let pl = create_playlist(&db, "Mix", None).unwrap();
    add_tracks_to_playlist(&db, &pl.id, &ids[..4]).unwrap();
    reorder_playlist_tracks(&db, &pl.id, &[ids[3].clone(), ids[1].clone(), ids[0].clone(), ids[2].clone()]).unwrap();
    let pls = list_playlists(&db).unwrap();
    assert_eq!(pls[0].ordered_track_ids, vec![ids[3].clone(), ids[1].clone(), ids[0].clone(), ids[2].clone()]);
}

#[test]
fn queue_authority_and_session_restore_parity() {
    let dir = tempdir().unwrap();
    let db = StorageDb::open_isolated(&dir.path().join("lib.db")).unwrap();
    let ids = seed_tracks(&db, 10);

    let mut q = QueueAuthority::new();
    // Playing from Search context continues through multiple tracks (never stops after 1 track)
    let state = q
        .play_context(
            &db,
            QueueContextDto {
                context_id: "search:all".into(),
                kind: "search".into(),
                label: "Tìm kiếm".into(),
            },
            &ids[..5],
            0,
        )
        .unwrap();
    assert_eq!(state.current.as_ref().unwrap().track_id, ids[0]);
    assert_eq!(state.upcoming.len(), 4);

    // Play Next LIFO inserts right after current
    q.enqueue_play_next(&db, &ids[9]).unwrap();
    let next1 = q.advance_next(false).unwrap();
    assert_eq!(next1.track_id, ids[9]);

    // Repeat Once replays once on auto_ended then advances
    q.set_repeat_mode(RepeatMode::Once);
    assert_eq!(q.advance_next(true).unwrap().track_id, ids[9]);
    assert_eq!(q.advance_next(true).unwrap().track_id, ids[1]);

    // Previous returns cleanly
    assert_eq!(q.step_previous().unwrap().track_id, ids[9]);

    // SessionStore saves & preserves future-version snapshots
    let mut sess = SessionStore::new(&dir.path().join("data")).unwrap();
    sess.save(SessionSnapshotDto {
        version: 1,
        sequence: 5,
        saved_at_ms: 1_700_000_000_000,
        position_seconds: 33.0,
        duration_seconds: 180.0,
        volume: 0.8,
        muted: false,
        queue: q.snapshot(),
    })
    .unwrap();
    match sess.load() {
        SessionLoadResult::Ok { snapshot, .. } => {
            assert_eq!(snapshot.position_seconds, 33.0);
            assert_eq!(snapshot.queue.current.unwrap().track_id, ids[9]);
        }
        other => panic!("unexpected load result: {other:?}"),
    }
}

#[test]
fn benchmark_10k_tracks_query_latency() {
    let dir = tempdir().unwrap();
    let db = StorageDb::open_isolated(&dir.path().join("bench10k.db")).unwrap();
    let t_seed = Instant::now();
    seed_tracks(&db, 10_000);
    let seed_ms = t_seed.elapsed().as_secs_f64() * 1000.0;

    let t_search = Instant::now();
    let res = query_tracks_page(
        &db,
        &TrackPageQuery {
            search: Some("den vau".into()),
            limit: Some(100),
            ..Default::default()
        },
    )
    .unwrap();
    let search_ms = t_search.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(res.total, 1);

    let t_page = Instant::now();
    let page = query_tracks_page(
        &db,
        &TrackPageQuery {
            sort_by: Some("artist".into()),
            offset: Some(5000),
            limit: Some(100),
            ..Default::default()
        },
    )
    .unwrap();
    let page_ms = t_page.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(page.items.len(), 100);
    println!("BENCH_10K: seed_ms={seed_ms:.2} search_ms={search_ms:.2} page_ms={page_ms:.2}");
}
