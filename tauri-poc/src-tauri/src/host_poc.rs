use std::{
    collections::{HashMap, HashSet, VecDeque},
    fs,
    net::{IpAddr, Ipv4Addr, SocketAddr},
    path::{Path, PathBuf},
    sync::{Arc, Once, RwLock},
    time::{Duration, UNIX_EPOCH},
};

use axum::{
    Json, Router,
    body::Body,
    extract::{Path as AxumPath, Query, State},
    http::{HeaderMap, HeaderName, HeaderValue, Method, Request, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use chrono::{SecondsFormat, Utc};
use hyper_util::{
    rt::{TokioExecutor, TokioIo},
    server::conn::auto::Builder as HyperBuilder,
};
use not_windows_audio::{compute_waveform_peaks, decode_reference_pcm_sha256};
use rand::RngCore;
use rcgen::{CertificateParams, DnType, ExtendedKeyUsagePurpose, KeyPair, PKCS_ECDSA_P256_SHA256, SanType};
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::{
    fs::File,
    io::{AsyncReadExt, AsyncSeekExt, SeekFrom},
    net::TcpListener,
    sync::{oneshot, watch},
};
use tokio_rustls::TlsAcceptor;
use tower::ServiceExt;
use uuid::Uuid;

use crate::isolation::assert_path_isolated;

const INVITE_ALPHABET: &[u8] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const NON_STREAM_TIMEOUT_SECS: u64 = 15;
const MAX_AUDIT_ENTRIES: usize = 120;

static RUSTLS_INIT: Once = Once::new();

fn ensure_rustls_provider() {
    RUSTLS_INIT.call_once(|| {
        let _ = rustls::crypto::ring::default_provider().install_default();
    });
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostStatusDto {
    pub running: bool,
    pub host_id: String,
    pub display_name: String,
    pub port: u16,
    pub listen_addresses: Vec<String>,
    pub fingerprint_sha256: String,
    pub short_fingerprint: String,
    pub mdns_active: bool,
    pub shared_tracks_count: usize,
    pub authorized_devices: Vec<DeviceSummaryDto>,
    pub active_invite_code: Option<String>,
    pub pairing_payload_json: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceSummaryDto {
    pub device_id: String,
    pub device_name: String,
    pub platform: String,
    pub auth_state: String,
    pub client_installation_id: Option<String>,
    pub enrolled_at: String,
    pub revoked_at: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestAuditEntry {
    pub timestamp: String,
    pub method: String,
    pub path: String,
    pub status: u16,
    pub device_id: Option<String>,
    pub range_header: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct PersistedIdentity {
    host_id: String,
    display_name: String,
    cert_der_b64: String,
    key_pkcs8_der_b64: String,
    fingerprint_sha256: String,
    short_fingerprint: String,
    devices: Vec<StoredDevice>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct StoredDevice {
    device_id: String,
    device_name: String,
    platform: String,
    auth_state: String, // "authorized" | "revoked"
    token_salt: String,
    token_hash: String,
    client_installation_id: Option<String>,
    enrolled_at: String,
    revoked_at: Option<String>,
}

#[derive(Clone, Debug)]
struct ActiveInvite {
    code: String,
    expires_at_ms: i64,
    used: bool,
}

#[derive(Clone, Debug)]
struct FixtureTrack {
    track_id: String,
    path: PathBuf,
    title: String,
    artist: String,
    album: String,
    album_key: String,
    codec: String,
    container: String,
    mime_type: String,
    sample_rate_hz: u32,
    bit_depth: u32,
    channels: u16,
    duration_ms: u64,
    file_size_bytes: u64,
    mtime_ms: u64,
    track_number: u32,
    waveform_peaks: Vec<f32>,
}

struct HostInner {
    state_file: PathBuf,
    identity: PersistedIdentity,
    port: u16,
    listen_addresses: Vec<String>,
    tracks: Vec<FixtureTrack>,
    invite: Option<ActiveInvite>,
    used_nonces: HashSet<String>,
    audit_log: VecDeque<RequestAuditEntry>,
}

impl HostInner {
    fn save(&self) {
        if let Ok(json) = serde_json::to_string_pretty(&self.identity) {
            let _ = fs::write(&self.state_file, json);
        }
    }

    fn record_audit(
        &mut self,
        method: &str,
        path: &str,
        status: u16,
        device_id: Option<String>,
        range_header: Option<String>,
    ) {
        if self.audit_log.len() >= MAX_AUDIT_ENTRIES {
            self.audit_log.pop_front();
        }
        self.audit_log.push_back(RequestAuditEntry {
            timestamp: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
            method: method.into(),
            path: path.into(),
            status,
            device_id,
            range_header,
        });
    }

    fn create_invite_code(&mut self) -> (String, String) {
        let mut rng = rand::thread_rng();
        let mut chars = Vec::with_capacity(12);
        for _ in 0..12 {
            let mut b = [0u8; 1];
            rng.fill_bytes(&mut b);
            chars.push(INVITE_ALPHABET[(b[0] as usize) % INVITE_ALPHABET.len()] as char);
        }
        let code = format!(
            "{}-{}-{}",
            chars[0..4].iter().collect::<String>(),
            chars[4..8].iter().collect::<String>(),
            chars[8..12].iter().collect::<String>()
        );
        let expires_at = Utc::now() + chrono::Duration::minutes(5);
        self.invite = Some(ActiveInvite {
            code: code.clone(),
            expires_at_ms: expires_at.timestamp_millis(),
            used: false,
        });

        let endpoints: Vec<serde_json::Value> = self
            .listen_addresses
            .iter()
            .map(|addr| {
                serde_json::json!({
                    "transport": "lan-https",
                    "address": addr,
                    "port": self.port
                })
            })
            .collect();

        let payload = serde_json::json!({
            "protocol": "doremi-pair",
            "version": 1,
            "hostId": self.identity.host_id,
            "hostName": self.identity.display_name,
            "endpoints": endpoints,
            "identityAlgorithm": "spki-sha256",
            "identityFingerprint": self.identity.fingerprint_sha256,
            "invitation": code,
            "expiresAt": expires_at.to_rfc3339_opts(SecondsFormat::Millis, true),
        });
        (code, payload.to_string())
    }
}

pub struct HostPocServer {
    inner: Arc<RwLock<HostInner>>,
    shutdown_tx: Option<watch::Sender<bool>>,
    server_task: Option<tokio::task::JoinHandle<()>>,
    mdns_daemon: Option<mdns_sd::ServiceDaemon>,
    mdns_active: bool,
    actual_port: u16,
}

impl HostPocServer {
    pub async fn start(
        data_dir: &Path,
        fixtures_dir: &Path,
        port: u16,
    ) -> Result<Self, String> {
        ensure_rustls_provider();
        assert_path_isolated(data_dir)?;
        assert_path_isolated(fixtures_dir)?;
        fs::create_dir_all(data_dir).map_err(|e| format!("HOST_DATA_DIR_ERR: {e}"))?;

        let state_file = data_dir.join("host-poc-state.json");
        let listen_addresses = detect_lan_ipv4s();
        let identity = load_or_create_identity(&state_file, &listen_addresses)?;
        let tracks = scan_fixture_tracks(fixtures_dir)?;

        let cert_der = URL_SAFE_NO_PAD
            .decode(&identity.cert_der_b64)
            .map_err(|e| format!("CERT_DECODE_ERR: {e}"))?;
        let key_der = URL_SAFE_NO_PAD
            .decode(&identity.key_pkcs8_der_b64)
            .map_err(|e| format!("KEY_DECODE_ERR: {e}"))?;

        let tls_config = rustls::ServerConfig::builder()
            .with_no_client_auth()
            .with_single_cert(
                vec![CertificateDer::from(cert_der)],
                PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(key_der)),
            )
            .map_err(|e| format!("TLS_CONFIG_ERR: {e}"))?;
        let acceptor = TlsAcceptor::from(Arc::new(tls_config));

        let bind_addr = SocketAddr::from((Ipv4Addr::UNSPECIFIED, port));
        let listener = TcpListener::bind(bind_addr)
            .await
            .map_err(|e| format!("HOST_BIND_ERR on {bind_addr}: {e}"))?;
        let actual_port = listener
            .local_addr()
            .map_err(|e| format!("LOCAL_ADDR_ERR: {e}"))?
            .port();

        let inner = Arc::new(RwLock::new(HostInner {
            state_file,
            identity: identity.clone(),
            port: actual_port,
            listen_addresses: listen_addresses.clone(),
            tracks,
            invite: None,
            used_nonces: HashSet::new(),
            audit_log: VecDeque::with_capacity(MAX_AUDIT_ENTRIES),
        }));

        // Register mDNS _doremi._tcp.local (non-fatal if blocked in test sandbox)
        let (mdns_daemon, mdns_active) = register_mdns(
            &identity.host_id,
            &identity.display_name,
            &identity.short_fingerprint,
            actual_port,
            listen_addresses.first().map(String::as_str).unwrap_or("127.0.0.1"),
        );

        let router = build_router(Arc::clone(&inner));
        let (shutdown_tx, mut shutdown_rx) = watch::channel(false);
        let (ready_tx, ready_rx) = oneshot::channel::<()>();

        let server_task = tokio::spawn(async move {
            let _ = ready_tx.send(());
            loop {
                tokio::select! {
                    _ = shutdown_rx.changed() => {
                        if *shutdown_rx.borrow() {
                            break;
                        }
                    }
                    accepted = listener.accept() => {
                        let Ok((stream, peer_addr)) = accepted else {
                            continue;
                        };
                        if !is_private_or_loopback(peer_addr.ip()) {
                            drop(stream);
                            continue;
                        }
                        let acceptor = acceptor.clone();
                        let router = router.clone();
                        let mut conn_shutdown = shutdown_rx.clone();
                        tokio::spawn(async move {
                            let Ok(tls_stream) = acceptor.accept(stream).await else {
                                return;
                            };
                            let io = TokioIo::new(tls_stream);
                            let service = hyper::service::service_fn(move |req: Request<hyper::body::Incoming>| {
                                let router = router.clone();
                                async move {
                                    let is_stream = req.uri().path().starts_with("/api/v1/stream/");
                                    let mapped = req.map(Body::new);
                                    if is_stream {
                                        Ok::<Response, std::convert::Infallible>(
                                            router.oneshot(mapped).await.unwrap_or_else(|e| match e {}),
                                        )
                                    } else {
                                        match tokio::time::timeout(
                                            Duration::from_secs(NON_STREAM_TIMEOUT_SECS),
                                            router.oneshot(mapped),
                                        )
                                        .await
                                        {
                                            Ok(Ok(resp)) => Ok(resp),
                                            Ok(Err(e)) => match e {},
                                            Err(_) => Ok(json_error(
                                                StatusCode::REQUEST_TIMEOUT,
                                                "REQUEST_TIMEOUT",
                                                "Request exceeded 15s timeout",
                                            )),
                                        }
                                    }
                                }
                            });
                            let builder = HyperBuilder::new(TokioExecutor::new());
                            let conn = builder.serve_connection(io, service);
                            tokio::select! {
                                _ = conn => {}
                                _ = conn_shutdown.changed() => {}
                            }
                        });
                    }
                }
            }
        });

        let _ = ready_rx.await;

        Ok(Self {
            inner,
            shutdown_tx: Some(shutdown_tx),
            server_task: Some(server_task),
            mdns_daemon,
            mdns_active,
            actual_port,
        })
    }

    pub fn port(&self) -> u16 {
        self.actual_port
    }

    pub fn create_invite(&self) -> (String, String) {
        self.inner.write().unwrap().create_invite_code()
    }

    pub fn revoke_device(&self, device_id: &str) -> Result<DeviceSummaryDto, String> {
        let mut guard = self.inner.write().unwrap();
        let now = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
        let Some(dev) = guard
            .identity
            .devices
            .iter_mut()
            .find(|d| d.device_id == device_id)
        else {
            return Err(format!("DEVICE_NOT_FOUND: {device_id}"));
        };
        dev.auth_state = "revoked".into();
        dev.token_hash.clear();
        dev.token_salt.clear();
        dev.revoked_at = Some(now);
        let summary = DeviceSummaryDto {
            device_id: dev.device_id.clone(),
            device_name: dev.device_name.clone(),
            platform: dev.platform.clone(),
            auth_state: dev.auth_state.clone(),
            client_installation_id: dev.client_installation_id.clone(),
            enrolled_at: dev.enrolled_at.clone(),
            revoked_at: dev.revoked_at.clone(),
        };
        guard.save();
        Ok(summary)
    }

    pub fn status(&self) -> HostStatusDto {
        let guard = self.inner.read().unwrap();
        let (active_invite_code, pairing_payload_json) = match &guard.invite {
            Some(inv) if !inv.used && Utc::now().timestamp_millis() < inv.expires_at_ms => {
                let endpoints: Vec<serde_json::Value> = guard
                    .listen_addresses
                    .iter()
                    .map(|addr| {
                        serde_json::json!({
                            "transport": "lan-https",
                            "address": addr,
                            "port": guard.port
                        })
                    })
                    .collect();
                let payload = serde_json::json!({
                    "protocol": "doremi-pair",
                    "version": 1,
                    "hostId": guard.identity.host_id,
                    "hostName": guard.identity.display_name,
                    "endpoints": endpoints,
                    "identityAlgorithm": "spki-sha256",
                    "identityFingerprint": guard.identity.fingerprint_sha256,
                    "invitation": inv.code,
                    "expiresAt": chrono::DateTime::from_timestamp_millis(inv.expires_at_ms)
                        .unwrap_or_else(Utc::now)
                        .to_rfc3339_opts(SecondsFormat::Millis, true),
                });
                (Some(inv.code.clone()), Some(payload.to_string()))
            }
            _ => (None, None),
        };
        HostStatusDto {
            running: true,
            host_id: guard.identity.host_id.clone(),
            display_name: guard.identity.display_name.clone(),
            port: guard.port,
            listen_addresses: guard.listen_addresses.clone(),
            fingerprint_sha256: guard.identity.fingerprint_sha256.clone(),
            short_fingerprint: guard.identity.short_fingerprint.clone(),
            mdns_active: self.mdns_active,
            shared_tracks_count: guard.tracks.len(),
            authorized_devices: guard
                .identity
                .devices
                .iter()
                .map(|d| DeviceSummaryDto {
                    device_id: d.device_id.clone(),
                    device_name: d.device_name.clone(),
                    platform: d.platform.clone(),
                    auth_state: d.auth_state.clone(),
                    client_installation_id: d.client_installation_id.clone(),
                    enrolled_at: d.enrolled_at.clone(),
                    revoked_at: d.revoked_at.clone(),
                })
                .collect(),
            active_invite_code,
            pairing_payload_json,
        }
    }

    pub fn audit_log(&self) -> Vec<RequestAuditEntry> {
        self.inner.read().unwrap().audit_log.iter().cloned().collect()
    }

    pub fn stop(&mut self) {
        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(true);
        }
        if let Some(task) = self.server_task.take() {
            task.abort();
        }
        if let Some(daemon) = self.mdns_daemon.take() {
            let _ = daemon.shutdown();
        }
    }

    pub async fn stop_and_wait(&mut self) {
        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(true);
        }
        if let Some(task) = self.server_task.take() {
            let _ = tokio::time::timeout(Duration::from_secs(2), task).await;
        }
        if let Some(daemon) = self.mdns_daemon.take() {
            let _ = daemon.shutdown();
        }
    }
}

impl Drop for HostPocServer {
    fn drop(&mut self) {
        self.stop();
    }
}

fn build_router(inner: Arc<RwLock<HostInner>>) -> Router {
    Router::new()
        .route("/api/v1/capabilities", get(handle_capabilities))
        .route("/api/v1/enrollment/requests", post(handle_enroll))
        .route("/api/v1/auth/disconnect", post(handle_disconnect))
        .route("/api/v1/auth/rotate-token", post(handle_rotate_token))
        .route("/api/v1/remote/provision", post(handle_remote_provision))
        .route("/api/v1/library/summary", get(handle_library_summary))
        .route("/api/v1/library/tracks", get(handle_library_tracks))
        .route("/api/v1/library/tracks/{track_id}", get(handle_library_track_by_id))
        .route("/api/v1/library/albums", get(handle_library_albums))
        .route("/api/v1/library/artists", get(handle_library_artists))
        .route("/api/v1/library/tracks/{track_id}/artwork", get(handle_track_artwork))
        .route("/api/v1/library/tracks/{track_id}/lyrics", get(handle_track_lyrics))
        .route("/api/v1/library/tracks/{track_id}/waveform", get(handle_track_waveform))
        .route("/api/v1/playback/shuffle", post(handle_playback_shuffle))
        .route("/api/v1/playback/recommendations", post(handle_playback_shuffle))
        .route("/api/v1/playback/session", post(handle_playback_session))
        .route("/api/v1/stream/{track_id}", get(handle_stream).head(handle_stream))
        .fallback(handle_not_found)
        .with_state(inner)
}

fn json_ok(val: serde_json::Value) -> Response {
    let mut resp = (StatusCode::OK, Json(val)).into_response();
    resp.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    resp
}

fn json_error(status: StatusCode, code: &str, message: &str) -> Response {
    let mut resp = (
        status,
        Json(serde_json::json!({ "code": code, "message": message })),
    )
        .into_response();
    resp.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    resp
}

fn authenticate(headers: &HeaderMap, inner: &HostInner) -> Result<String, Response> {
    let Some(raw) = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
    else {
        return Err(json_error(
            StatusCode::UNAUTHORIZED,
            "AUTH_FAILED",
            "Missing Authorization Bearer token",
        ));
    };
    let Some(token) = raw.strip_prefix("Bearer ").map(str::trim) else {
        return Err(json_error(
            StatusCode::UNAUTHORIZED,
            "AUTH_FAILED",
            "Invalid Authorization scheme",
        ));
    };
    if token.starts_with("r1.") {
        return Err(json_error(
            StatusCode::UNAUTHORIZED,
            "AUTH_FAILED",
            "Scoped remote tokens are not valid on LAN direct transport",
        ));
    }
    let Some((device_id, secret)) = token.split_once('.') else {
        return Err(json_error(
            StatusCode::UNAUTHORIZED,
            "AUTH_FAILED",
            "Malformed device token",
        ));
    };
    let Some(device) = inner
        .identity
        .devices
        .iter()
        .find(|d| d.device_id == device_id)
    else {
        return Err(json_error(
            StatusCode::UNAUTHORIZED,
            "AUTH_FAILED",
            "Unknown device credential",
        ));
    };
    if device.auth_state == "revoked" {
        return Err(json_error(
            StatusCode::FORBIDDEN,
            "ACCESS_REVOKED",
            "Device access has been revoked by Host",
        ));
    }
    let computed = hash_salted(&device.token_salt, secret);
    if !constant_time_eq(computed.as_bytes(), device.token_hash.as_bytes()) {
        return Err(json_error(
            StatusCode::UNAUTHORIZED,
            "AUTH_FAILED",
            "Invalid device secret",
        ));
    }
    Ok(device.device_id.clone())
}

async fn handle_capabilities(State(state): State<Arc<RwLock<HostInner>>>) -> Response {
    let mut guard = state.write().unwrap();
    let enrollment_open = guard
        .invite
        .as_ref()
        .is_some_and(|i| !i.used && Utc::now().timestamp_millis() < i.expires_at_ms);
    let body = serde_json::json!({
        "apiVersion": 2,
        "protocolVersion": 1,
        "features": {
            "hostShuffle": true,
            "hostRecommendation": true,
            "persistentDeviceIdentity": true,
            "trackWaveform": true,
            "remoteAccess": false
        },
        "minSupportedApiVersion": "1",
        "appName": "DoReMi",
        "appVersion": "2.0.0-m02.poc",
        "hostId": guard.identity.host_id,
        "hostDisplayName": guard.identity.display_name,
        "hostFingerprintSha256": guard.identity.fingerprint_sha256,
        "shortFingerprint": guard.identity.short_fingerprint,
        "supportedTransports": ["lan-direct"],
        "authRequired": true,
        "enrollmentOpen": enrollment_open,
        "directStreamOnly": true
    });
    guard.record_audit("GET", "/api/v1/capabilities", 200, None, None);
    json_ok(body)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct EnrollRequest {
    invite_code: String,
    device_name: String,
    platform: String,
    client_nonce: String,
    client_installation_id: Option<String>,
}

async fn handle_enroll(
    State(state): State<Arc<RwLock<HostInner>>>,
    Json(req): Json<EnrollRequest>,
) -> Response {
    let mut guard = state.write().unwrap();
    if req.client_nonce.trim().len() < 8 {
        guard.record_audit("POST", "/api/v1/enrollment/requests", 400, None, None);
        return json_error(StatusCode::BAD_REQUEST, "INVALID_NONCE", "Nonce too short");
    }
    if guard.used_nonces.contains(&req.client_nonce) {
        guard.record_audit("POST", "/api/v1/enrollment/requests", 409, None, None);
        return json_error(StatusCode::CONFLICT, "REPLAY_DETECTED", "Nonce already used");
    }
    let normalized_invite = req.invite_code.trim().to_ascii_uppercase();
    let invite_ok = match &guard.invite {
        Some(inv) if !inv.used && Utc::now().timestamp_millis() < inv.expires_at_ms => {
            constant_time_eq(inv.code.as_bytes(), normalized_invite.as_bytes())
        }
        Some(inv) if Utc::now().timestamp_millis() >= inv.expires_at_ms => {
            guard.record_audit("POST", "/api/v1/enrollment/requests", 410, None, None);
            return json_error(StatusCode::GONE, "ENROLLMENT_EXPIRED", "Invite code expired");
        }
        _ => false,
    };
    if !invite_ok {
        guard.record_audit("POST", "/api/v1/enrollment/requests", 401, None, None);
        return json_error(
            StatusCode::UNAUTHORIZED,
            "INVALID_INVITE",
            "Invalid or already used invite code",
        );
    }

    if let Some(inv) = &mut guard.invite {
        inv.used = true;
    }
    guard.used_nonces.insert(req.client_nonce.clone());

    let secret = random_token(32);
    let salt = random_token(16);
    let token_hash = hash_salted(&salt, &secret);
    let now = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);

    // Deduplicate by clientInstallationId when provided (M01-R11 parity)
    let device_id = if let Some(install_id) = &req.client_installation_id {
        if let Some(existing) = guard
            .identity
            .devices
            .iter_mut()
            .find(|d| d.client_installation_id.as_deref() == Some(install_id.as_str()))
        {
            existing.device_name = req.device_name.clone();
            existing.auth_state = "authorized".into();
            existing.token_salt = salt;
            existing.token_hash = token_hash;
            existing.revoked_at = None;
            existing.device_id.clone()
        } else {
            let id = Uuid::new_v4().to_string();
            guard.identity.devices.push(StoredDevice {
                device_id: id.clone(),
                device_name: req.device_name.clone(),
                platform: req.platform.clone(),
                auth_state: "authorized".into(),
                token_salt: salt,
                token_hash,
                client_installation_id: Some(install_id.clone()),
                enrolled_at: now,
                revoked_at: None,
            });
            id
        }
    } else {
        let id = Uuid::new_v4().to_string();
        guard.identity.devices.push(StoredDevice {
            device_id: id.clone(),
            device_name: req.device_name.clone(),
            platform: req.platform.clone(),
            auth_state: "authorized".into(),
            token_salt: salt,
            token_hash,
            client_installation_id: None,
            enrolled_at: now,
            revoked_at: None,
        });
        id
    };

    let device_token = format!("{device_id}.{secret}");
    let request_id = Uuid::new_v4().to_string();
    let poll_token = random_token(16);
    guard.save();
    guard.record_audit(
        "POST",
        "/api/v1/enrollment/requests",
        200,
        Some(device_id.clone()),
        None,
    );

    json_ok(serde_json::json!({
        "status": "approved",
        "requestId": request_id,
        "pollToken": poll_token,
        "deviceId": device_id,
        "deviceToken": device_token
    }))
}

async fn handle_disconnect(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => {
            guard.record_audit("POST", "/api/v1/auth/disconnect", resp.status().as_u16(), None, None);
            return resp;
        }
    };
    guard.record_audit("POST", "/api/v1/auth/disconnect", 200, Some(device_id), None);
    json_ok(serde_json::json!({ "disconnected": true }))
}

async fn handle_rotate_token(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let secret = random_token(32);
    let salt = random_token(16);
    let token_hash = hash_salted(&salt, &secret);
    if let Some(dev) = guard
        .identity
        .devices
        .iter_mut()
        .find(|d| d.device_id == device_id)
    {
        dev.token_salt = salt;
        dev.token_hash = token_hash;
    }
    guard.save();
    let rotated_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
    guard.record_audit("POST", "/api/v1/auth/rotate-token", 200, Some(device_id.clone()), None);
    json_ok(serde_json::json!({
        "deviceId": device_id,
        "deviceToken": format!("{device_id}.{secret}"),
        "rotatedAt": rotated_at
    }))
}

async fn handle_remote_provision(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let body = serde_json::json!({
        "hostId": guard.identity.host_id,
        "deviceId": device_id,
        "remoteAccessEnabled": false,
        "descriptor": null,
        "remoteCredential": null,
        "issuedAt": Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
    });
    guard.record_audit("POST", "/api/v1/remote/provision", 200, Some(device_id), None);
    json_ok(body)
}

async fn handle_library_summary(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => {
            guard.record_audit("GET", "/api/v1/library/summary", resp.status().as_u16(), None, None);
            return resp;
        }
    };
    let albums: HashSet<&str> = guard.tracks.iter().map(|t| t.album_key.as_str()).collect();
    let artists: HashSet<&str> = guard.tracks.iter().map(|t| t.artist.as_str()).collect();
    let body = serde_json::json!({
        "hostId": guard.identity.host_id,
        "hostDisplayName": guard.identity.display_name,
        "totalSharedTracks": guard.tracks.len(),
        "totalAlbums": albums.len(),
        "totalArtists": artists.len(),
        "sharedSourceCount": 1,
        "updatedAt": Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
    });
    guard.record_audit("GET", "/api/v1/library/summary", 200, Some(device_id), None);
    json_ok(body)
}

#[derive(Deserialize)]
struct PageParams {
    offset: Option<usize>,
    limit: Option<usize>,
    q: Option<String>,
}

fn track_to_dto(t: &FixtureTrack) -> serde_json::Value {
    serde_json::json!({
        "trackId": t.track_id,
        "albumKey": t.album_key,
        "title": t.title,
        "artist": t.artist,
        "album": t.album,
        "albumArtist": t.artist,
        "genre": "Lossless Test",
        "year": 2026,
        "trackNumber": t.track_number,
        "trackTotal": 5,
        "discNumber": 1,
        "discTotal": 1,
        "durationMs": t.duration_ms,
        "codec": t.codec,
        "container": t.container,
        "sampleRateHz": t.sample_rate_hz,
        "bitDepth": t.bit_depth,
        "bitrateBps": (t.sample_rate_hz as u64) * (t.bit_depth as u64) * (t.channels as u64),
        "channels": t.channels,
        "fileSizeBytes": t.file_size_bytes,
        "sourceRevision": format!("{}:{}", t.file_size_bytes, t.mtime_ms),
        "availabilityState": "available",
        "hasArtwork": false,
        "artworkHash": null,
        "hasLyrics": true
    })
}

async fn handle_library_tracks(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Query(params): Query<PageParams>,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => {
            guard.record_audit("GET", "/api/v1/library/tracks", resp.status().as_u16(), None, None);
            return resp;
        }
    };
    let mut list: Vec<&FixtureTrack> = guard.tracks.iter().collect();
    if let Some(q) = &params.q {
        let needle = q.trim().to_lowercase();
        if !needle.is_empty() {
            list.retain(|t| {
                t.title.to_lowercase().contains(&needle)
                    || t.artist.to_lowercase().contains(&needle)
                    || t.album.to_lowercase().contains(&needle)
            });
        }
    }
    let total = list.len();
    let offset = params.offset.unwrap_or(0).min(total);
    let limit = params.limit.unwrap_or(100).clamp(1, 200);
    let end = (offset + limit).min(total);
    let items: Vec<serde_json::Value> = list[offset..end].iter().map(|t| track_to_dto(t)).collect();
    let body = serde_json::json!({
        "items": items,
        "total": total,
        "offset": offset,
        "limit": limit,
        "hasMore": end < total,
        "catalogRevision": "m02-rust-host-rev-1"
    });
    guard.record_audit("GET", "/api/v1/library/tracks", 200, Some(device_id), None);
    json_ok(body)
}

async fn handle_library_track_by_id(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    AxumPath(track_id): AxumPath<String>,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let found = guard.tracks.iter().find(|t| t.track_id == track_id).map(track_to_dto);
    match found {
        Some(dto) => {
            guard.record_audit(
                "GET",
                &format!("/api/v1/library/tracks/{track_id}"),
                200,
                Some(device_id),
                None,
            );
            json_ok(dto)
        }
        None => json_error(StatusCode::NOT_FOUND, "TRACK_NOT_FOUND", "Track not found"),
    }
}

async fn handle_library_albums(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Query(params): Query<PageParams>,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let mut map: HashMap<String, (String, String, usize, u64, String)> = HashMap::new();
    for t in &guard.tracks {
        let entry = map.entry(t.album_key.clone()).or_insert_with(|| {
            (t.album.clone(), t.artist.clone(), 0, 0, t.track_id.clone())
        });
        entry.2 += 1;
        entry.3 += t.duration_ms;
    }
    let items: Vec<serde_json::Value> = map
        .into_iter()
        .map(|(key, (title, artist, count, dur, cover_id))| {
            serde_json::json!({
                "albumKey": key,
                "title": title,
                "artist": artist,
                "year": 2026,
                "trackCount": count,
                "totalDurationMs": dur,
                "coverTrackId": cover_id,
                "coverHash": null
            })
        })
        .collect();
    let total = items.len();
    let offset = params.offset.unwrap_or(0).min(total);
    let limit = params.limit.unwrap_or(100).clamp(1, 200);
    let end = (offset + limit).min(total);
    guard.record_audit("GET", "/api/v1/library/albums", 200, Some(device_id), None);
    json_ok(serde_json::json!({
        "items": items[offset..end],
        "total": total,
        "offset": offset,
        "limit": limit,
        "hasMore": end < total,
        "catalogRevision": "m02-rust-host-rev-1"
    }))
}

async fn handle_library_artists(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Query(params): Query<PageParams>,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let mut map: HashMap<String, (usize, HashSet<String>)> = HashMap::new();
    for t in &guard.tracks {
        let entry = map
            .entry(t.artist.clone())
            .or_insert_with(|| (0, HashSet::new()));
        entry.0 += 1;
        entry.1.insert(t.album_key.clone());
    }
    let items: Vec<serde_json::Value> = map
        .into_iter()
        .map(|(name, (tracks, albums))| {
            serde_json::json!({
                "name": name,
                "trackCount": tracks,
                "albumCount": albums.len()
            })
        })
        .collect();
    let total = items.len();
    let offset = params.offset.unwrap_or(0).min(total);
    let limit = params.limit.unwrap_or(100).clamp(1, 200);
    let end = (offset + limit).min(total);
    guard.record_audit("GET", "/api/v1/library/artists", 200, Some(device_id), None);
    json_ok(serde_json::json!({
        "items": items[offset..end],
        "total": total,
        "offset": offset,
        "limit": limit,
        "hasMore": end < total,
        "catalogRevision": "m02-rust-host-rev-1"
    }))
}

async fn handle_track_artwork(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let guard = state.read().unwrap();
    if let Err(resp) = authenticate(&headers, &guard) {
        return resp;
    }
    json_error(
        StatusCode::NOT_FOUND,
        "ARTWORK_NOT_FOUND",
        "No custom artwork on synthetic fixture",
    )
}

async fn handle_track_lyrics(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    AxumPath(track_id): AxumPath<String>,
) -> Response {
    let guard = state.read().unwrap();
    if let Err(resp) = authenticate(&headers, &guard) {
        return resp;
    }
    let Some(track) = guard.tracks.iter().find(|t| t.track_id == track_id) else {
        return json_error(StatusCode::NOT_FOUND, "TRACK_NOT_FOUND", "Track not found");
    };
    json_ok(serde_json::json!({
        "trackId": track.track_id,
        "source": "embedded",
        "format": "lrc",
        "rawText": "[00:00.00] NỐT 2.0 Rust Host Streaming Test\n[00:02.00] Lossless direct byte transfer verified",
        "lines": [
            { "timeMs": 0, "text": "NỐT 2.0 Rust Host Streaming Test" },
            { "timeMs": 2000, "text": "Lossless direct byte transfer verified" }
        ],
        "sidecarPath": null
    }))
}

async fn handle_track_waveform(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    AxumPath(track_id): AxumPath<String>,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let peaks = guard
        .tracks
        .iter()
        .find(|t| t.track_id == track_id)
        .map(|t| t.waveform_peaks.clone());
    match peaks {
        Some(p) => {
            guard.record_audit(
                "GET",
                &format!("/api/v1/library/tracks/{track_id}/waveform"),
                200,
                Some(device_id),
                None,
            );
            json_ok(serde_json::json!({ "ok": true, "peaks": p }))
        }
        None => json_error(StatusCode::NOT_FOUND, "TRACK_NOT_FOUND", "Track not found"),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ShuffleReq {
    request_id: Option<String>,
    id_format: Option<String>,
}

async fn handle_playback_shuffle(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Json(req): Json<ShuffleReq>,
) -> Response {
    let mut guard = state.write().unwrap();
    let device_id = match authenticate(&headers, &guard) {
        Ok(id) => id,
        Err(resp) => return resp,
    };
    let host_id = guard.identity.host_id.clone();
    let raw_ids: Vec<String> = guard.tracks.iter().map(|t| t.track_id.clone()).collect();
    let composite = req.id_format.as_deref() != Some("raw");
    let track_ids: Vec<String> = if composite {
        raw_ids
            .iter()
            .map(|id| format!("remote::{host_id}::{id}"))
            .collect()
    } else {
        raw_ids.clone()
    };
    guard.record_audit("POST", "/api/v1/playback/shuffle", 200, Some(device_id), None);
    json_ok(serde_json::json!({
        "requestId": req.request_id.unwrap_or_else(|| Uuid::new_v4().to_string()),
        "sourceId": host_id,
        "trackIds": track_ids,
        "rawTrackIds": raw_ids,
        "apiVersion": 2
    }))
}

async fn handle_playback_session(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let guard = state.read().unwrap();
    if let Err(resp) = authenticate(&headers, &guard) {
        return resp;
    }
    json_ok(serde_json::json!({ "accepted": true }))
}

async fn handle_stream(
    State(state): State<Arc<RwLock<HostInner>>>,
    method: Method,
    headers: HeaderMap,
    AxumPath(track_id): AxumPath<String>,
) -> Response {
    let range_hdr = headers
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);
    let corr_hdr = headers
        .get("x-doremi-correlation")
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);

    let (device_id, track) = {
        let mut guard = state.write().unwrap();
        let dev_id = match authenticate(&headers, &guard) {
            Ok(id) => id,
            Err(resp) => {
                guard.record_audit(
                    method.as_str(),
                    &format!("/api/v1/stream/{track_id}"),
                    resp.status().as_u16(),
                    None,
                    range_hdr,
                );
                return resp;
            }
        };
        let Some(track) = guard.tracks.iter().find(|t| t.track_id == track_id).cloned() else {
            guard.record_audit(
                method.as_str(),
                &format!("/api/v1/stream/{track_id}"),
                404,
                Some(dev_id),
                range_hdr,
            );
            return json_error(StatusCode::NOT_FOUND, "TRACK_NOT_FOUND", "Track not found");
        };
        (dev_id, track)
    };

    let file_size = track.file_size_bytes;
    let (status, start, end) = if let Some(ref raw_range) = range_hdr {
        match parse_single_range(raw_range, file_size) {
            Ok((s, e)) => (StatusCode::PARTIAL_CONTENT, s, e),
            Err(code) => {
                let mut resp = json_error(StatusCode::RANGE_NOT_SATISFIABLE, code, "Invalid Range header");
                if let Ok(val) = HeaderValue::from_str(&format!("bytes */{file_size}")) {
                    resp.headers_mut().insert(header::CONTENT_RANGE, val);
                }
                state.write().unwrap().record_audit(
                    method.as_str(),
                    &format!("/api/v1/stream/{track_id}"),
                    416,
                    Some(device_id),
                    range_hdr,
                );
                return resp;
            }
        }
    } else {
        (StatusCode::OK, 0, file_size.saturating_sub(1))
    };

    let content_length = if file_size == 0 { 0 } else { end - start + 1 };

    let body = if method == Method::HEAD || content_length == 0 {
        Body::empty()
    } else {
        let Ok(mut file) = File::open(&track.path).await else {
            return json_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "INTERNAL_ERROR",
                "Failed to open fixture audio file",
            );
        };
        if file.seek(SeekFrom::Start(start)).await.is_err() {
            return json_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "INTERNAL_ERROR",
                "Failed to seek audio file",
            );
        }
        let mut buf = vec![0u8; content_length as usize];
        if file.read_exact(&mut buf).await.is_err() {
            return json_error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "INTERNAL_ERROR",
                "Failed to read requested range",
            );
        }
        Body::from(buf)
    };

    let mut resp = Response::new(body);
    *resp.status_mut() = status;
    let h = resp.headers_mut();
    h.insert(header::CONTENT_TYPE, HeaderValue::from_str(&track.mime_type).unwrap());
    h.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
    h.insert(header::CONTENT_LENGTH, HeaderValue::from_str(&content_length.to_string()).unwrap());
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    if status == StatusCode::PARTIAL_CONTENT {
        h.insert(
            header::CONTENT_RANGE,
            HeaderValue::from_str(&format!("bytes {start}-{end}/{file_size}")).unwrap(),
        );
    }
    let etag = format!("\"doremi-{}-{}-{}\"", track.track_id, file_size, track.mtime_ms);
    if let Ok(v) = HeaderValue::from_str(&etag) {
        h.insert(header::ETAG, v);
    }
    if let Ok(v) = HeaderValue::from_str(&format!("{}:{}", file_size, track.mtime_ms)) {
        h.insert(HeaderName::from_static("x-doremi-source-revision"), v);
    }
    h.insert(
        HeaderName::from_static("x-doremi-transfer-mode"),
        HeaderValue::from_static("direct-original"),
    );
    h.insert(
        HeaderName::from_static("x-doremi-stream-admission"),
        HeaderValue::from_static("v1"),
    );
    if let Some(corr) = corr_hdr
        && let Ok(v) = HeaderValue::from_str(&corr)
    {
        h.insert(HeaderName::from_static("x-doremi-correlation"), v);
    }

    state.write().unwrap().record_audit(
        method.as_str(),
        &format!("/api/v1/stream/{track_id}"),
        status.as_u16(),
        Some(device_id),
        range_hdr,
    );
    resp
}

async fn handle_not_found() -> Response {
    json_error(StatusCode::NOT_FOUND, "NOT_FOUND", "Endpoint not found")
}

fn parse_single_range(header_val: &str, file_size: u64) -> Result<(u64, u64), &'static str> {
    if file_size == 0 {
        return Err("INVALID_RANGE");
    }
    let Some(spec) = header_val.trim().strip_prefix("bytes=") else {
        return Err("INVALID_RANGE");
    };
    if spec.contains(',') {
        return Err("MULTI_RANGE_UNSUPPORTED");
    }
    let Some((start_s, end_s)) = spec.split_once('-') else {
        return Err("INVALID_RANGE");
    };
    if start_s.is_empty() {
        let suffix: u64 = end_s.parse().map_err(|_| "INVALID_RANGE")?;
        if suffix == 0 {
            return Err("INVALID_RANGE");
        }
        let start = file_size.saturating_sub(suffix);
        return Ok((start, file_size - 1));
    }
    let start: u64 = start_s.parse().map_err(|_| "INVALID_RANGE")?;
    if start >= file_size {
        return Err("INVALID_RANGE");
    }
    let end = if end_s.is_empty() {
        file_size - 1
    } else {
        let parsed: u64 = end_s.parse().map_err(|_| "INVALID_RANGE")?;
        if parsed < start {
            return Err("INVALID_RANGE");
        }
        parsed.min(file_size - 1)
    };
    Ok((start, end))
}

fn load_or_create_identity(
    state_file: &Path,
    lan_ips: &[String],
) -> Result<PersistedIdentity, String> {
    if state_file.exists()
        && let Ok(text) = fs::read_to_string(state_file)
        && let Ok(parsed) = serde_json::from_str::<PersistedIdentity>(&text)
    {
        return Ok(parsed);
    }

    let key_pair = KeyPair::generate_for(&PKCS_ECDSA_P256_SHA256)
        .map_err(|e| format!("KEYGEN_ERR: {e}"))?;
    let mut params = CertificateParams::new(vec!["doremi.local".into(), "localhost".into()])
        .map_err(|e| format!("CERT_PARAMS_ERR: {e}"))?;
    params
        .distinguished_name
        .push(DnType::CommonName, "DoReMi Personal Host");
    params.extended_key_usages = vec![ExtendedKeyUsagePurpose::ServerAuth];
    params
        .subject_alt_names
        .push(SanType::IpAddress(IpAddr::V4(Ipv4Addr::LOCALHOST)));
    for ip_str in lan_ips {
        if let Ok(ip) = ip_str.parse::<IpAddr>() {
            params.subject_alt_names.push(SanType::IpAddress(ip));
        }
    }
    let cert = params
        .self_signed(&key_pair)
        .map_err(|e| format!("CERT_SIGN_ERR: {e}"))?;

    let spki_der = key_pair.public_key_der();
    let digest = Sha256::digest(&spki_der);
    let fingerprint_sha256 = digest
        .iter()
        .map(|b| format!("{b:02X}"))
        .collect::<Vec<_>>()
        .join(":");
    let hex_compact: String = digest.iter().take(8).map(|b| format!("{b:02X}")).collect();
    let short_fingerprint = format!(
        "{}-{}-{}-{}",
        &hex_compact[0..4],
        &hex_compact[4..8],
        &hex_compact[8..12],
        &hex_compact[12..16]
    );

    // Deterministic UUIDv4-shaped hostId from first 16 bytes of SPKI SHA-256 (exact match with x509-cert.ts)
    let mut uuid_bytes = [0u8; 16];
    uuid_bytes.copy_from_slice(&digest[0..16]);
    uuid_bytes[6] = (uuid_bytes[6] & 0x0f) | 0x40;
    uuid_bytes[8] = (uuid_bytes[8] & 0x3f) | 0x80;
    let host_id = Uuid::from_bytes(uuid_bytes).to_string();

    let identity = PersistedIdentity {
        host_id,
        display_name: "NỐT 2.0 Rust Host POC".into(),
        cert_der_b64: URL_SAFE_NO_PAD.encode(cert.der().as_ref()),
        key_pkcs8_der_b64: URL_SAFE_NO_PAD.encode(key_pair.serialize_der()),
        fingerprint_sha256,
        short_fingerprint,
        devices: Vec::new(),
    };
    if let Ok(json) = serde_json::to_string_pretty(&identity) {
        let _ = fs::write(state_file, json);
    }
    Ok(identity)
}

fn scan_fixture_tracks(fixtures_dir: &Path) -> Result<Vec<FixtureTrack>, String> {
    let entries = [
        (
            "11111111-1111-4111-8111-111111111101",
            "fixture-flac-16-44100.flac",
            "Nốt Nhạc Thử Nghiệm 16/44.1",
            "flac",
            "audio/flac",
            1,
        ),
        (
            "11111111-1111-4111-8111-111111111102",
            "fixture-alac-16-44100.m4a",
            "Apple Lossless Thử Nghiệm",
            "m4a",
            "audio/mp4",
            2,
        ),
        (
            "11111111-1111-4111-8111-111111111103",
            "fixture-flac-24-96000.flac",
            "Hi-Res Reference 24/96",
            "flac",
            "audio/flac",
            3,
        ),
        (
            "11111111-1111-4111-8111-111111111104",
            "fixture-flac-24-192000.flac",
            "Ultra Hi-Res Reference 24/192",
            "flac",
            "audio/flac",
            4,
        ),
        (
            "11111111-1111-4111-8111-111111111105",
            "fixture-wav-16-44100.wav",
            "PCM Reference WAV 16/44.1",
            "wav",
            "audio/wav",
            5,
        ),
    ];

    let mut tracks = Vec::new();
    for (id, fname, title, container, mime, num) in entries {
        let path = fixtures_dir.join(fname);
        if !path.exists() {
            continue;
        }
        let meta = fs::metadata(&path).map_err(|e| format!("FIXTURE_META_ERR: {e}"))?;
        let mtime_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let decoded = decode_reference_pcm_sha256(&path)
            .map_err(|e| format!("FIXTURE_PROBE_ERR {fname}: {e}"))?;
        let peaks = compute_waveform_peaks(&path, 128).unwrap_or_else(|_| vec![0.25; 128]);
        let duration_ms = decoded
            .total_frames
            .map(|f| (f * 1000) / u64::from(decoded.sample_rate_hz.max(1)))
            .unwrap_or(4000);
        tracks.push(FixtureTrack {
            track_id: id.into(),
            path,
            title: title.into(),
            artist: "NỐT Synthetic Ensemble".into(),
            album: "M02 Audio Reference Suite".into(),
            album_key: "m02-audio-reference-suite::not-synthetic-ensemble".into(),
            codec: decoded.codec,
            container: container.into(),
            mime_type: mime.into(),
            sample_rate_hz: decoded.sample_rate_hz,
            bit_depth: decoded.valid_bits,
            channels: decoded.channels,
            duration_ms,
            file_size_bytes: meta.len(),
            mtime_ms,
            track_number: num,
            waveform_peaks: peaks,
        });
    }
    Ok(tracks)
}

fn detect_lan_ipv4s() -> Vec<String> {
    let mut ips = Vec::new();
    if let Ok(ip) = local_ip_address::local_ip()
        && let IpAddr::V4(v4) = ip
        && is_private_v4(v4)
    {
        ips.push(v4.to_string());
    }
    if !ips.iter().any(|s| s == "127.0.0.1") {
        ips.push("127.0.0.1".into());
    }
    ips
}

fn is_private_v4(ip: Ipv4Addr) -> bool {
    ip.is_private() || ip.is_loopback() || ip.is_link_local()
}

fn is_private_or_loopback(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_private_v4(v4),
        IpAddr::V6(v6) => {
            v6.is_loopback()
                || (v6.segments()[0] & 0xfe00) == 0xfc00
                || v6.to_ipv4_mapped().is_some_and(is_private_v4)
        }
    }
}

fn register_mdns(
    host_id: &str,
    display_name: &str,
    short_fp: &str,
    port: u16,
    ip_addr: &str,
) -> (Option<mdns_sd::ServiceDaemon>, bool) {
    let Ok(daemon) = mdns_sd::ServiceDaemon::new() else {
        return (None, false);
    };
    let mut props = HashMap::new();
    props.insert("v".into(), "1".into());
    props.insert("id".into(), host_id.into());
    props.insert("name".into(), display_name.into());
    props.insert("port".into(), port.to_string());
    props.insert("mode".into(), "lan-direct".into());
    props.insert("fp".into(), short_fp.into());
    props.insert("addr".into(), ip_addr.into());

    let host_label = format!("not-poc-{}.local.", &host_id[..8]);
    let instance_name = format!("NOT-M02-{}", &host_id[..8]);
    match mdns_sd::ServiceInfo::new(
        "_doremi._tcp.local.",
        &instance_name,
        &host_label,
        ip_addr,
        port,
        Some(props),
    ) {
        Ok(info) => {
            if daemon.register(info).is_ok() {
                (Some(daemon), true)
            } else {
                let _ = daemon.shutdown();
                (None, false)
            }
        }
        Err(_) => {
            let _ = daemon.shutdown();
            (None, false)
        }
    }
}

fn random_token(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buf);
    URL_SAFE_NO_PAD.encode(buf)
}

fn hash_salted(salt: &str, secret: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(salt.as_bytes());
    hasher.update(b":");
    hasher.update(secret.as_bytes());
    hasher
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixtures_path() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../qa/fixtures/not-2.0-m02-audio")
            .canonicalize()
            .expect("fixtures dir")
    }

    #[tokio::test]
    async fn full_rust_host_wire_protocol_pairing_range_seek_restart_and_revoke() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let mut host = HostPocServer::start(tmp.path(), &fixtures_path(), 0)
            .await
            .expect("start rust host");
        let port = host.port();
        let host_id_before = host.status().host_id;
        let fp_before = host.status().fingerprint_sha256;
        let (invite, payload_json) = host.create_invite();
        assert!(payload_json.contains("\"protocol\":\"doremi-pair\""));

        let client = reqwest::Client::builder()
            .danger_accept_invalid_certs(true)
            .build()
            .expect("reqwest client");
        let base = format!("https://127.0.0.1:{port}");

        // 1. Capabilities
        let caps: serde_json::Value = client
            .get(format!("{base}/api/v1/capabilities"))
            .send()
            .await
            .expect("caps")
            .json()
            .await
            .expect("caps json");
        assert_eq!(caps["apiVersion"], 2);
        assert_eq!(caps["hostId"], host_id_before);

        // 2. Unauthenticated request rejected with 401 AUTH_FAILED
        let unauth = client
            .get(format!("{base}/api/v1/library/tracks"))
            .send()
            .await
            .expect("unauth");
        assert_eq!(unauth.status(), StatusCode::UNAUTHORIZED);

        // 3. Pair via enrollment endpoint
        let enroll: serde_json::Value = client
            .post(format!("{base}/api/v1/enrollment/requests"))
            .json(&serde_json::json!({
                "inviteCode": invite,
                "deviceName": "Rust Wire Test Android",
                "platform": "android",
                "clientNonce": "nonce-1234567890abcdef",
                "clientInstallationId": "install-uuid-m02-test"
            }))
            .send()
            .await
            .expect("enroll")
            .json()
            .await
            .expect("enroll json");
        assert_eq!(enroll["status"], "approved");
        let device_id = enroll["deviceId"].as_str().unwrap().to_string();
        let token = enroll["deviceToken"].as_str().unwrap().to_string();

        // 4. Catalog load
        let tracks: serde_json::Value = client
            .get(format!("{base}/api/v1/library/tracks?offset=0&limit=50"))
            .bearer_auth(&token)
            .send()
            .await
            .expect("tracks")
            .json()
            .await
            .expect("tracks json");
        assert_eq!(tracks["total"], 5);
        let flac_id = tracks["items"][0]["trackId"].as_str().unwrap().to_string();
        let alac_id = tracks["items"][1]["trackId"].as_str().unwrap().to_string();

        // 5. FLAC HTTP 206 Range & ALAC HTTP 206 Range
        let flac_r = client
            .get(format!("{base}/api/v1/stream/{flac_id}"))
            .bearer_auth(&token)
            .header("Range", "bytes=0-4095")
            .send()
            .await
            .expect("flac range");
        assert_eq!(flac_r.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(flac_r.headers()["x-doremi-transfer-mode"], "direct-original");
        let flac_bytes = flac_r.bytes().await.expect("flac bytes");
        assert_eq!(flac_bytes.len(), 4096);
        assert_eq!(&flac_bytes[0..4], b"fLaC");

        let alac_r = client
            .get(format!("{base}/api/v1/stream/{alac_id}"))
            .bearer_auth(&token)
            .header("Range", "bytes=4096-8191")
            .send()
            .await
            .expect("alac range");
        assert_eq!(alac_r.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(alac_r.bytes().await.expect("alac bytes").len(), 4096);

        // 6. Waveform endpoint (pure Rust, zero FFmpeg)
        let wf: serde_json::Value = client
            .get(format!("{base}/api/v1/library/tracks/{flac_id}/waveform"))
            .bearer_auth(&token)
            .send()
            .await
            .expect("waveform")
            .json()
            .await
            .expect("waveform json");
        assert_eq!(wf["ok"], true);
        assert_eq!(wf["peaks"].as_array().unwrap().len(), 128);

        // 7. Host restart -> identity & token persist for silent reconnect
        host.stop_and_wait().await;
        drop(host);
        let mut host2 = HostPocServer::start(tmp.path(), &fixtures_path(), port)
            .await
            .expect("restart host");
        assert_eq!(host2.status().host_id, host_id_before);
        assert_eq!(host2.status().fingerprint_sha256, fp_before);

        let reconn = client
            .get(format!("{base}/api/v1/library/summary"))
            .bearer_auth(&token)
            .send()
            .await
            .expect("reconnect summary");
        assert_eq!(reconn.status(), StatusCode::OK);

        // 8. Immediate fail-closed revoke -> 403 ACCESS_REVOKED on both catalog & stream
        host2.revoke_device(&device_id).expect("revoke");
        let after_revoke_cat = client
            .get(format!("{base}/api/v1/library/tracks"))
            .bearer_auth(&token)
            .send()
            .await
            .expect("post-revoke catalog");
        assert_eq!(after_revoke_cat.status(), StatusCode::FORBIDDEN);
        let err_json: serde_json::Value = after_revoke_cat.json().await.expect("err json");
        assert_eq!(err_json["code"], "ACCESS_REVOKED");

        let after_revoke_stream = client
            .get(format!("{base}/api/v1/stream/{flac_id}"))
            .bearer_auth(&token)
            .send()
            .await
            .expect("post-revoke stream");
        assert_eq!(after_revoke_stream.status(), StatusCode::FORBIDDEN);

        host2.stop();
    }
}
