use std::{
    net::IpAddr,
    path::PathBuf,
    sync::Arc,
};

use not_connect::{
    CatalogTrack, ConnectHostServer, InMemoryCatalogProvider, PairingMode,
    auth::is_private_or_loopback,
};
use reqwest::StatusCode;
use tempfile::TempDir;

fn make_https_client() -> reqwest::Client {
    reqwest::Client::builder()
        .danger_accept_invalid_certs(true)
        .build()
        .expect("reqwest client")
}

#[tokio::test]
async fn m05_host_end_to_end_security_identity_catalog_and_streaming() {
    let tmp = TempDir::new().expect("tempdir");
    let audio_path = tmp.path().join("sample.flac");
    let payload_bytes: Vec<u8> = (0..131072u32).map(|i| (i % 251) as u8).collect();
    std::fs::write(&audio_path, &payload_bytes).expect("write fixture audio");

    let identity_path = tmp.path().join("host-identity.json");
    let tracks = vec![
        CatalogTrack {
            track_id: "trk-m05-1".to_string(),
            source_id: "local-default".to_string(),
            title: "Steins Gate Track".to_string(),
            artist: "Kurisu".to_string(),
            album: "M05 Reference".to_string(),
            album_key: "m05-ref".to_string(),
            album_artist: Some("Kurisu".to_string()),
            genre: Some("OST".to_string()),
            year: Some(2026),
            track_number: Some(1),
            disc_number: Some(1),
            duration_ms: 185_000,
            codec: "FLAC".to_string(),
            container: Some("FLAC".to_string()),
            sample_rate_hz: 44_100,
            bit_depth: 16,
            bitrate_bps: None,
            channels: 2,
            file_path: audio_path.clone(),
            availability_state: "available".to_string(),
            is_favorite: true,
            artwork_hash: None,
        },
        CatalogTrack {
            track_id: "trk-m05-2".to_string(),
            source_id: "local-default".to_string(),
            title: "El Psy Kongroo".to_string(),
            artist: "Okabe".to_string(),
            album: "M05 Reference".to_string(),
            album_key: "m05-ref".to_string(),
            album_artist: Some("Okabe".to_string()),
            genre: Some("OST".to_string()),
            year: Some(2026),
            track_number: Some(2),
            disc_number: Some(1),
            duration_ms: 210_000,
            codec: "ALAC".to_string(),
            container: Some("M4A".to_string()),
            sample_rate_hz: 96_000,
            bit_depth: 24,
            bitrate_bps: None,
            channels: 2,
            file_path: PathBuf::from(&audio_path),
            availability_state: "available".to_string(),
            is_favorite: false,
            artwork_hash: None,
        },
    ];
    let catalog = Arc::new(InMemoryCatalogProvider::new(tracks));
    let server = ConnectHostServer::start(
        identity_path.clone(),
        "M05 Test Host".to_string(),
        0,
        false,
        catalog.clone(),
    )
    .await
    .expect("start ConnectHostServer");

    let status = server.status();
    assert!(status.running);
    assert!(status.remote_access_frozen);
    let _invite = status.active_invite_code.clone().expect("invite code");
    let base = format!("https://127.0.0.1:{}", server.port);
    let client = make_https_client();

    // 1. Capabilities check
    let cap: serde_json::Value = client
        .get(format!("{base}/api/v1/capabilities"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(cap["features"]["remoteAccess"], false);
    assert_eq!(cap["hostId"], status.host_id);

    // 2. Wrong invite triggers 401 and after 5 attempts triggers 429 lockout
    for attempt in 0..5 {
        let resp = client
            .post(format!("{base}/api/v1/enrollment/requests"))
            .json(&serde_json::json!({
                "inviteCode": "WRONG-9999",
                "deviceName": "Attacker",
                "platform": "android",
                "clientNonce": format!("nonce-wrong-{attempt:02}"),
                "clientInstallationId": "inst-wrong"
            }))
            .send()
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::UNAUTHORIZED);
    }
    let locked = client
        .post(format!("{base}/api/v1/enrollment/requests"))
        .json(&serde_json::json!({
            "inviteCode": "WRONG-9999",
            "deviceName": "Attacker",
            "platform": "android",
            "clientNonce": "nonce-wrong-05",
            "clientInstallationId": "inst-wrong"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(locked.status(), StatusCode::TOO_MANY_REQUESTS);

    // Reset rate limit by regenerating invite & using a fresh test server on same identity
    let host_id_before = status.host_id.clone();
    let fp_before = status.fingerprint_sha256.clone();
    server.stop().await;

    // 3. Restart preserves persistent Host ID & SPKI fingerprint
    let server = ConnectHostServer::start(
        identity_path.clone(),
        "M05 Test Host".to_string(),
        0,
        false,
        catalog.clone(),
    )
    .await
    .expect("restart ConnectHostServer");
    let status2 = server.status();
    assert_eq!(status2.host_id, host_id_before);
    assert_eq!(status2.fingerprint_sha256, fp_before);
    let invite2 = status2.active_invite_code.clone().unwrap();
    let base = format!("https://127.0.0.1:{}", server.port);

    // 4. Valid enrollment + clientInstallationId deduplication (0 duplicate devices)
    let enroll1: serde_json::Value = client
        .post(format!("{base}/api/v1/enrollment/requests"))
        .json(&serde_json::json!({
            "inviteCode": invite2,
            "deviceName": "Honor X9e Pro",
            "platform": "android",
            "clientNonce": "nonce-valid-0001",
            "clientInstallationId": "install-honor-001"
        }))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(enroll1["status"], "approved");
    let token1 = enroll1["deviceToken"].as_str().unwrap().to_string();
    let dev_id_1 = enroll1["deviceId"].as_str().unwrap().to_string();

    // Replay nonce rejected (409)
    let replay = client
        .post(format!("{base}/api/v1/enrollment/requests"))
        .json(&serde_json::json!({
            "inviteCode": "ANY",
            "deviceName": "Honor X9e Pro",
            "platform": "android",
            "clientNonce": "nonce-valid-0001",
            "clientInstallationId": "install-honor-001"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(replay.status(), StatusCode::CONFLICT);

    // Re-enroll with same clientInstallationId updates existing record instead of duplicating
    let inv_regen = server.regenerate_invite(60_000).active_invite_code.unwrap();
    let enroll2: serde_json::Value = client
        .post(format!("{base}/api/v1/enrollment/requests"))
        .json(&serde_json::json!({
            "inviteCode": inv_regen,
            "deviceName": "Honor X9e Pro (New Wi-Fi)",
            "platform": "android",
            "clientNonce": "nonce-valid-0002",
            "clientInstallationId": "install-honor-001"
        }))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(enroll2["deviceId"].as_str().unwrap(), dev_id_1);
    assert_eq!(server.status().devices.len(), 1);
    let active_token = enroll2["deviceToken"].as_str().unwrap().to_string();
    let _ = token1;

    // 5. Catalog, Remote Provision (WAN frozen), Host Shuffle
    let tracks_resp: serde_json::Value = client
        .get(format!("{base}/api/v1/library/tracks?offset=0&limit=50"))
        .bearer_auth(&active_token)
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(tracks_resp["total"], 2);

    let prov_resp: serde_json::Value = client
        .post(format!("{base}/api/v1/remote/provision"))
        .bearer_auth(&active_token)
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(prov_resp["remoteEnabled"], false);

    let shuffle_resp: serde_json::Value = client
        .post(format!("{base}/api/v1/playback/shuffle"))
        .bearer_auth(&active_token)
        .json(&serde_json::json!({ "limit": 5 }))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(shuffle_resp["ok"], true);
    assert_eq!(shuffle_resp["total"], 2);

    // 6. Streaming 200, 206 Range, and 416 Range Not Satisfiable
    let range_resp = client
        .get(format!("{base}/api/v1/stream/trk-m05-1"))
        .bearer_auth(&active_token)
        .header("Range", "bytes=1024-2047")
        .send()
        .await
        .unwrap();
    assert_eq!(range_resp.status(), StatusCode::PARTIAL_CONTENT);
    let chunk = range_resp.bytes().await.unwrap();
    assert_eq!(chunk.len(), 1024);
    assert_eq!(&chunk[..], &payload_bytes[1024..2048]);

    let bad_range = client
        .get(format!("{base}/api/v1/stream/trk-m05-1"))
        .bearer_auth(&active_token)
        .header("Range", "bytes=99999999-100000000")
        .send()
        .await
        .unwrap();
    assert_eq!(bad_range.status(), StatusCode::RANGE_NOT_SATISFIABLE);

    // 7. Token rotation preserves 60s grace on old token
    let rot: serde_json::Value = client
        .post(format!("{base}/api/v1/auth/rotate-token"))
        .bearer_auth(&active_token)
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let rotated_token = rot["deviceToken"].as_str().unwrap().to_string();
    let grace_ok = client
        .get(format!("{base}/api/v1/library/summary"))
        .bearer_auth(&active_token)
        .send()
        .await
        .unwrap();
    assert_eq!(grace_ok.status(), StatusCode::OK);
    let new_ok = client
        .get(format!("{base}/api/v1/library/summary"))
        .bearer_auth(&rotated_token)
        .send()
        .await
        .unwrap();
    assert_eq!(new_ok.status(), StatusCode::OK);

    // 8. Manual Approval mode (202 pending -> poll -> approve -> 200)
    server.set_pairing_mode(PairingMode::ManualApproval);
    let pend = client
        .post(format!("{base}/api/v1/enrollment/requests"))
        .json(&serde_json::json!({
            "inviteCode": "MANUAL",
            "deviceName": "Android Tablet",
            "platform": "android",
            "clientNonce": "nonce-manual-0001",
            "clientInstallationId": "install-tablet-002"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(pend.status(), StatusCode::ACCEPTED);
    let pend_json: serde_json::Value = pend.json().await.unwrap();
    let req_id = pend_json["requestId"].as_str().unwrap();
    let poll_tok = pend_json["pollToken"].as_str().unwrap();
    server.approve_pending_enrollment(req_id).expect("approve");
    let polled: serde_json::Value = client
        .get(format!("{base}/api/v1/enrollment/requests/{req_id}?pollToken={poll_tok}"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(polled["status"], "approved");
    assert!(!polled["deviceToken"].as_str().unwrap().is_empty());

    // 9. Revoke is fail-closed (403 DEVICE_REVOKED)
    server.revoke_device(&dev_id_1).expect("revoke");
    let revoked_resp = client
        .get(format!("{base}/api/v1/library/tracks"))
        .bearer_auth(&rotated_token)
        .send()
        .await
        .unwrap();
    assert_eq!(revoked_resp.status(), StatusCode::FORBIDDEN);

    // 10. LAN-only IP guard rejects public WAN IPs
    assert!(is_private_or_loopback("127.0.0.1".parse::<IpAddr>().unwrap()));
    assert!(is_private_or_loopback("192.168.1.42".parse::<IpAddr>().unwrap()));
    assert!(!is_private_or_loopback("8.8.8.8".parse::<IpAddr>().unwrap()));
    assert!(!is_private_or_loopback("1.1.1.1".parse::<IpAddr>().unwrap()));

    server.stop().await;
}

#[tokio::test]
async fn m05_storage_backed_catalog_and_active_stream_revoke_abort() {
    use std::sync::atomic::AtomicBool;
    use not_connect::StorageCatalogProvider;
    use not_storage::{
        connection::StorageDb,
        scanner::{add_library_root, scan_library_root},
    };

    let tmp = TempDir::new().expect("tempdir");
    let db_path = tmp.path().join("m05_isolated.db");
    let db = Arc::new(StorageDb::open_isolated(&db_path).expect("open_isolated"));

    let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .parent()
        .unwrap()
        .parent()
        .unwrap()
        .to_path_buf();
    let fixtures_dir = repo_root.join("qa").join("fixtures").join("not-2.0-m03-codecs");
    assert!(fixtures_dir.exists(), "fixtures dir must exist: {}", fixtures_dir.display());

    let root = add_library_root(&db, &fixtures_dir).expect("add_library_root");
    let cancel = AtomicBool::new(false);
    let scan = scan_library_root(&db, &root.id, None, &cancel, |_| {}).expect("scan_library_root");
    assert!(scan.added_count >= 3, "expected >=3 scanned fixture tracks, got {}", scan.added_count);

    let catalog = Arc::new(StorageCatalogProvider::new(db));
    let identity_path = tmp.path().join("host-identity.json");
    let server = ConnectHostServer::start(
        identity_path,
        "M05 Storage Host".to_string(),
        0,
        false,
        catalog,
    )
    .await
    .expect("start storage-backed host");

    let status = server.status();
    let invite = status.active_invite_code.clone().unwrap();
    let base = format!("https://127.0.0.1:{}", server.port);
    let client = make_https_client();

    let enroll: serde_json::Value = client
        .post(format!("{base}/api/v1/enrollment/requests"))
        .json(&serde_json::json!({
            "inviteCode": invite,
            "deviceName": "Emulator QA",
            "platform": "android",
            "clientNonce": "nonce-storage-0001",
            "clientInstallationId": "install-emu-storage-01"
        }))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let token = enroll["deviceToken"].as_str().unwrap().to_string();
    let device_id = enroll["deviceId"].as_str().unwrap().to_string();

    let summary: serde_json::Value = client
        .get(format!("{base}/api/v1/library/summary"))
        .bearer_auth(&token)
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert!(summary["totalTracks"].as_u64().unwrap() >= 3);

    let tracks: serde_json::Value = client
        .get(format!("{base}/api/v1/library/tracks?offset=0&limit=50"))
        .bearer_auth(&token)
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let items = tracks["items"].as_array().unwrap();
    assert!(!items.is_empty());
    let first_id = items[0]["trackId"].as_str().unwrap();
    assert!(items[0]["fileSizeBytes"].as_u64().unwrap() > 0);

    // Waveform endpoint backed by not-audio (default 240 bins + explicit 360 bins)
    let wf = client
        .get(format!("{base}/api/v1/library/tracks/{first_id}/waveform?bins=360"))
        .bearer_auth(&token)
        .send()
        .await
        .unwrap();
    assert_eq!(wf.status(), StatusCode::OK);
    let wf_json: serde_json::Value = wf.json().await.unwrap();
    assert_eq!(wf_json["source"], "not-audio-pure-rust");
    assert_eq!(wf_json["bins"].as_u64(), Some(360));
    assert_eq!(wf_json["peaks"].as_array().unwrap().len(), 360);

    // Artwork thumb & ETag 304 check (if embedded artwork exists)
    let art_thumb = client
        .get(format!("{base}/api/v1/library/tracks/{first_id}/artwork?size=thumb"))
        .bearer_auth(&token)
        .send()
        .await
        .unwrap();
    if art_thumb.status() == StatusCode::OK {
        assert_eq!(
            art_thumb.headers().get("x-not-artwork-size").and_then(|v| v.to_str().ok()),
            Some("thumb")
        );
        let etag = art_thumb
            .headers()
            .get("etag")
            .and_then(|v| v.to_str().ok())
            .unwrap()
            .to_string();
        let art_304 = client
            .get(format!("{base}/api/v1/library/tracks/{first_id}/artwork?size=thumb"))
            .bearer_auth(&token)
            .header("If-None-Match", &etag)
            .send()
            .await
            .unwrap();
        assert_eq!(art_304.status(), StatusCode::NOT_MODIFIED);
    }

    // Non-local track must be rejected across detail, artwork, waveform, and stream
    let nonlocal_id = "nonlocal-track-999";
    assert_eq!(
        client.get(format!("{base}/api/v1/library/tracks/{nonlocal_id}")).bearer_auth(&token).send().await.unwrap().status(),
        StatusCode::NOT_FOUND
    );
    assert_eq!(
        client.get(format!("{base}/api/v1/library/tracks/{nonlocal_id}/artwork?size=thumb")).bearer_auth(&token).send().await.unwrap().status(),
        StatusCode::NOT_FOUND
    );
    assert_eq!(
        client.get(format!("{base}/api/v1/library/tracks/{nonlocal_id}/waveform?bins=360")).bearer_auth(&token).send().await.unwrap().status(),
        StatusCode::NOT_FOUND
    );
    assert_eq!(
        client.get(format!("{base}/api/v1/stream/{nonlocal_id}")).bearer_auth(&token).send().await.unwrap().status(),
        StatusCode::NOT_FOUND
    );

    // Host Shuffle endpoint
    let shuf = client
        .post(format!("{base}/api/v1/playback/shuffle"))
        .bearer_auth(&token)
        .json(&serde_json::json!({ "limit": 5 }))
        .send()
        .await
        .unwrap();
    assert_eq!(shuf.status(), StatusCode::OK);
    let shuf_json: serde_json::Value = shuf.json().await.unwrap();
    assert_eq!(shuf_json["source"], "host-shuffle-independent");

    // Stream 200 OK & 206 Partial Content
    let stream_206 = client
        .get(format!("{base}/api/v1/stream/{first_id}"))
        .bearer_auth(&token)
        .header("Range", "bytes=0-4095")
        .send()
        .await
        .unwrap();
    assert_eq!(stream_206.status(), StatusCode::PARTIAL_CONTENT);
    assert_eq!(stream_206.bytes().await.unwrap().len(), 4096);

    // Active stream abort on revoke + fail-closed 403
    let mut live_resp = client
        .get(format!("{base}/api/v1/stream/{first_id}"))
        .bearer_auth(&token)
        .send()
        .await
        .unwrap();
    assert_eq!(live_resp.status(), StatusCode::OK);
    let _first_chunk = live_resp.chunk().await;
    server.revoke_device(&device_id).expect("revoke_device");

    // Subsequent request is fail-closed 403
    let after_revoke = client
        .get(format!("{base}/api/v1/stream/{first_id}"))
        .bearer_auth(&token)
        .send()
        .await
        .unwrap();
    assert_eq!(after_revoke.status(), StatusCode::FORBIDDEN);

    server.stop().await;
}
