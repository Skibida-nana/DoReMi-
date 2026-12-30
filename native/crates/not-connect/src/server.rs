use std::{
    collections::HashSet,
    net::SocketAddr,
    path::PathBuf,
    sync::{Arc, RwLock},
};

use axum::{
    Json, Router,
    body::Body,
    extract::{ConnectInfo, Path as AxumPath, Query, State},
    http::{HeaderMap, Method, Request, StatusCode, header},
    middleware::{self, Next},
    response::Response,
    routing::{get, post},
};
use chrono::{DateTime, SecondsFormat, Utc};
use hyper_util::{
    rt::{TokioExecutor, TokioIo},
    server::conn::auto::Builder as AutoConnBuilder,
    service::TowerToHyperService,
};
use rcgen::KeyPair;
use rustls::pki_types::{CertificateDer, PrivateKeyDer};
use serde::{Deserialize, Serialize};
use tokio::{net::TcpListener, sync::watch};
use tokio_rustls::TlsAcceptor;
use tower::limit::ConcurrencyLimitLayer;
use uuid::Uuid;

use crate::{
    auth::{
        EnrollmentRateLimiter, authenticate_bearer, constant_time_eq, hash_salted,
        is_private_or_loopback, json_error, json_ok, json_status, random_token,
    },
    catalog::CatalogProvider,
    discovery::{MdnsAdvertiser, list_lan_ipv4_addresses},
    identity::{
        DeviceSummaryDto, HostIdentity, InviteState, PairingMode, PendingEnrollment,
        PendingEnrollmentDto, build_qr_payload, create_invite, evaluate_certificate_health,
        inspect_certificate_pem, issue_certificate_for_keypair, issue_or_update_device,
        issue_poll_token, load_or_create_identity_for_ips, save_identity,
    },
    network_watcher::NetworkChangeWatcher,
    streaming::{ActiveStreamRegistry, stream_file_response},
};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostStatusDto {
    pub running: bool,
    pub host_id: String,
    pub display_name: String,
    pub port: u16,
    pub lan_ips: Vec<String>,
    pub base_urls: Vec<String>,
    pub fingerprint_sha256: String,
    pub short_fingerprint: String,
    pub pairing_mode: PairingMode,
    pub active_invite_code: Option<String>,
    pub invite_expires_at_ms: Option<i64>,
    pub devices: Vec<DeviceSummaryDto>,
    pub pending_enrollments: Vec<PendingEnrollmentDto>,
    pub qr_payload: Option<serde_json::Value>,
    pub mdns_active: bool,
    pub remote_access_frozen: bool,
    pub cert_san_ips: Vec<String>,
    pub cert_not_after: Option<String>,
    pub cert_renewed_count: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NetworkRefreshOutcome {
    pub endpoints_changed: bool,
    pub cert_renewed: bool,
    pub mdns_updated: bool,
    pub lan_ips: Vec<String>,
    pub cert_san_ips: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestAuditEntry {
    pub timestamp: String,
    pub method: String,
    pub path: String,
    pub status: u16,
    pub device_id: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostMomentRecord {
    pub id: String,
    pub track_id: String,
    pub recording_identity: String,
    pub edition_signature: Option<String>,
    pub timestamp_ms: i64,
    pub track_duration_ms: i64,
    pub label: String,
    pub created_at: String,
    pub updated_at: String,
    pub revision: i64,
    pub deleted_at: Option<String>,
    pub source_device_id: Option<String>,
}

pub struct HostInner {
    pub identity_path: PathBuf,
    pub identity: HostIdentity,
    pub port: u16,
    pub lan_ips: Vec<String>,
    pub cert_san_ips: Vec<String>,
    pub cert_not_after: Option<String>,
    pub cert_renewed_count: u64,
    pub pairing_mode: PairingMode,
    pub invite: Option<InviteState>,
    pub pending_enrollments: Vec<PendingEnrollment>,
    pub used_nonces: HashSet<String>,
    pub rate_limiter: EnrollmentRateLimiter,
    pub catalog: Arc<dyn CatalogProvider>,
    pub streams: ActiveStreamRegistry,
    pub audit: Vec<RequestAuditEntry>,
    pub moments_mvp_enabled: bool,
    pub moments: std::collections::HashMap<String, HostMomentRecord>,
}

impl HostInner {
    pub fn record_audit(
        &mut self,
        method: &str,
        path: &str,
        status: u16,
        device_id: Option<String>,
    ) {
        if self.audit.len() >= 256 {
            self.audit.remove(0);
        }
        self.audit.push(RequestAuditEntry {
            timestamp: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
            method: method.to_string(),
            path: path.to_string(),
            status,
            device_id,
        });
    }
}

pub type StatusChangeCallback = Arc<dyn Fn(HostStatusDto) + Send + Sync>;

pub struct ConnectHostServer {
    pub state: Arc<RwLock<HostInner>>,
    pub port: u16,
    tls_acceptor: Arc<RwLock<TlsAcceptor>>,
    mdns: Arc<std::sync::Mutex<Option<MdnsAdvertiser>>>,
    _network_watcher: Option<NetworkChangeWatcher>,
    status_callback: Arc<std::sync::Mutex<Option<StatusChangeCallback>>>,
    shutdown_tx: watch::Sender<bool>,
    task_handle: Option<tokio::task::JoinHandle<()>>,
}

fn extract_cert_diag(cert_pem: &str) -> (Vec<String>, Option<String>) {
    match inspect_certificate_pem(cert_pem) {
        Ok(c) => {
            let ips = c.ip_sans.into_iter().map(|ip| ip.to_string()).collect();
            let not_after = DateTime::from_timestamp(c.not_after_unix, 0)
                .map(|dt| dt.to_rfc3339_opts(SecondsFormat::Secs, true));
            (ips, not_after)
        }
        Err(_) => (Vec::new(), None),
    }
}

fn build_status_from_inner(guard: &HostInner, mdns_active: bool) -> HostStatusDto {
    let active_invite = guard
        .invite
        .as_ref()
        .filter(|i| !i.used && Utc::now().timestamp_millis() < i.expires_at_ms);
    let base_urls = guard
        .lan_ips
        .iter()
        .map(|ip| format!("https://{ip}:{}", guard.port))
        .collect();
    let qr_payload = Some(build_qr_payload(
        &guard.identity.host_id,
        &guard.identity.display_name,
        &guard.lan_ips,
        guard.port,
        &guard.identity.fingerprint_sha256,
        active_invite.map(|i| i.code.as_str()),
        active_invite.map(|i| i.expires_at_ms),
    ));
    HostStatusDto {
        running: true,
        host_id: guard.identity.host_id.clone(),
        display_name: guard.identity.display_name.clone(),
        port: guard.port,
        lan_ips: guard.lan_ips.clone(),
        base_urls,
        fingerprint_sha256: guard.identity.fingerprint_sha256.clone(),
        short_fingerprint: guard.identity.short_fingerprint.clone(),
        pairing_mode: guard.pairing_mode.clone(),
        active_invite_code: active_invite.map(|i| i.code.clone()),
        invite_expires_at_ms: active_invite.map(|i| i.expires_at_ms),
        devices: guard.identity.devices.iter().map(DeviceSummaryDto::from).collect(),
        pending_enrollments: guard
            .pending_enrollments
            .iter()
            .filter(|p| p.status == "pending")
            .map(PendingEnrollmentDto::from)
            .collect(),
        qr_payload,
        mdns_active,
        remote_access_frozen: true,
        cert_san_ips: guard.cert_san_ips.clone(),
        cert_not_after: guard.cert_not_after.clone(),
        cert_renewed_count: guard.cert_renewed_count,
    }
}

impl ConnectHostServer {
    pub async fn start(
        identity_path: PathBuf,
        display_name: String,
        bind_port: u16,
        enable_mdns: bool,
        catalog: Arc<dyn CatalogProvider>,
    ) -> Result<Self, String> {
        let lan_ips = list_lan_ipv4_addresses();
        Self::start_with_ips(identity_path, display_name, bind_port, enable_mdns, lan_ips, catalog).await
    }

    pub async fn start_with_ips(
        identity_path: PathBuf,
        display_name: String,
        bind_port: u16,
        enable_mdns: bool,
        lan_ips: Vec<String>,
        catalog: Arc<dyn CatalogProvider>,
    ) -> Result<Self, String> {
        let identity = load_or_create_identity_for_ips(&identity_path, &display_name, &lan_ips)
            .map_err(|e| format!("Identity error: {e}"))?;

        let tls_config = build_tls_config(&identity.cert_pem, &identity.key_pem)?;
        let tls_acceptor = Arc::new(RwLock::new(TlsAcceptor::from(Arc::new(tls_config))));

        let listener = TcpListener::bind(("0.0.0.0", bind_port))
            .await
            .map_err(|e| format!("Bind failed on 0.0.0.0:{bind_port}: {e}"))?;
        let actual_port = listener.local_addr().map_err(|e| e.to_string())?.port();

        let mdns_val = if enable_mdns {
            MdnsAdvertiser::start(
                &identity.host_id,
                &identity.display_name,
                actual_port,
                &identity.fingerprint_sha256,
                &lan_ips,
            )
            .ok()
        } else {
            None
        };
        let mdns = Arc::new(std::sync::Mutex::new(mdns_val));

        let (cert_san_ips, cert_not_after) = extract_cert_diag(&identity.cert_pem);
        let invite = Some(create_invite(15 * 60 * 1000));
        let inner = Arc::new(RwLock::new(HostInner {
            identity_path,
            identity,
            port: actual_port,
            lan_ips,
            cert_san_ips,
            cert_not_after,
            cert_renewed_count: 0,
            pairing_mode: PairingMode::OneTimeInvite,
            invite,
            pending_enrollments: Vec::new(),
            used_nonces: HashSet::new(),
            rate_limiter: EnrollmentRateLimiter::default(),
            catalog,
            streams: ActiveStreamRegistry::default(),
            audit: Vec::new(),
            moments_mvp_enabled: std::env::var("NOT_ENABLE_MOMENTS_MVP").is_ok_and(|v| v == "1"),
            moments: std::collections::HashMap::new(),
        }));

        let app = build_router(inner.clone());
        let (shutdown_tx, mut shutdown_rx) = watch::channel(false);
        let acceptor_for_loop = Arc::clone(&tls_acceptor);
        let shutdown_for_conns = shutdown_rx.clone();

        let task_handle = tokio::spawn(async move {
            loop {
                tokio::select! {
                    _ = shutdown_rx.changed() => {
                        if *shutdown_rx.borrow() {
                            break;
                        }
                    }
                    accepted = listener.accept() => {
                        let Ok((stream, peer_addr)) = accepted else { continue };
                        let acceptor = acceptor_for_loop.read().unwrap().clone();
                        let app_svc = app.clone();
                        let mut conn_shutdown = shutdown_for_conns.clone();
                        tokio::spawn(async move {
                            let tls_fut = acceptor.accept(stream);
                            let tls_stream = tokio::select! {
                                _ = conn_shutdown.changed() => return,
                                res = tls_fut => match res {
                                    Ok(s) => s,
                                    Err(_) => return,
                                }
                            };
                            let io = TokioIo::new(tls_stream);
                            let svc = TowerToHyperService::new(
                                tower::service_fn(move |mut req: Request<hyper::body::Incoming>| {
                                    req.extensions_mut().insert(ConnectInfo(peer_addr));
                                    let mut cloned = app_svc.clone();
                                    async move {
                                        tower::Service::call(&mut cloned, req.map(Body::new)).await
                                    }
                                })
                            );
                            let conn_builder = AutoConnBuilder::new(TokioExecutor::new());
                            let conn = conn_builder.serve_connection(io, svc);
                            tokio::select! {
                                _ = conn_shutdown.changed() => {}
                                _ = conn => {}
                            }
                        });
                    }
                }
            }
        });

        let status_callback: Arc<std::sync::Mutex<Option<StatusChangeCallback>>> =
            Arc::new(std::sync::Mutex::new(None));

        let (net_tx, mut net_rx) = tokio::sync::mpsc::unbounded_channel();
        let network_watcher = NetworkChangeWatcher::start(net_tx, shutdown_tx.subscribe()).ok();

        let inner_for_net = Arc::clone(&inner);
        let tls_for_net = Arc::clone(&tls_acceptor);
        let mdns_for_net = Arc::clone(&mdns);
        let cb_for_net = Arc::clone(&status_callback);
        let mut net_shutdown = shutdown_tx.subscribe();
        tokio::spawn(async move {
            loop {
                tokio::select! {
                    _ = net_shutdown.changed() => {
                        if *net_shutdown.borrow() {
                            break;
                        }
                    }
                    msg = net_rx.recv() => {
                        if msg.is_none() {
                            break;
                        }
                        // Debounce bursty Windows IP/interface notifications for 800ms
                        tokio::time::sleep(std::time::Duration::from_millis(800)).await;
                        while net_rx.try_recv().is_ok() {}
                        let fresh_ips = list_lan_ipv4_addresses();
                        if let Ok(outcome) = refresh_network_endpoints_inner(
                            &inner_for_net,
                            &tls_for_net,
                            &mdns_for_net,
                            fresh_ips,
                        ) {
                            if outcome.endpoints_changed || outcome.cert_renewed {
                                let mdns_active = mdns_for_net.lock().unwrap().is_some();
                                let dto = build_status_from_inner(&inner_for_net.read().unwrap(), mdns_active);
                                if let Some(cb) = cb_for_net.lock().unwrap().clone() {
                                    cb(dto);
                                }
                            }
                        }
                    }
                }
            }
        });

        Ok(Self {
            state: inner,
            port: actual_port,
            tls_acceptor,
            mdns,
            _network_watcher: network_watcher,
            status_callback,
            shutdown_tx,
            task_handle: Some(task_handle),
        })
    }

    pub fn set_on_status_changed(&self, cb: StatusChangeCallback) {
        *self.status_callback.lock().unwrap() = Some(cb);
    }

    pub fn refresh_network_endpoints(
        &self,
        new_lan_ips: Vec<String>,
    ) -> Result<NetworkRefreshOutcome, String> {
        let outcome = refresh_network_endpoints_inner(
            &self.state,
            &self.tls_acceptor,
            &self.mdns,
            new_lan_ips,
        )?;
        if outcome.endpoints_changed || outcome.cert_renewed {
            let mdns_active = self.mdns.lock().unwrap().is_some();
            let dto = build_status_from_inner(&self.state.read().unwrap(), mdns_active);
            if let Some(cb) = self.status_callback.lock().unwrap().clone() {
                cb(dto);
            }
        }
        Ok(outcome)
    }

    pub fn status(&self) -> HostStatusDto {
        let guard = self.state.read().unwrap();
        let mdns_active = self.mdns.lock().unwrap().is_some();
        build_status_from_inner(&guard, mdns_active)
    }

    pub fn revoke_invitation(&self) -> HostStatusDto {
        {
            let mut guard = self.state.write().unwrap();
            guard.invite = None;
        }
        self.status()
    }

    pub fn disconnect_device_streams(&self, device_id: &str) -> HostStatusDto {
        {
            let guard = self.state.read().unwrap();
            guard.streams.abort_device_streams(device_id);
        }
        self.status()
    }

    pub fn regenerate_invite(&self, ttl_ms: i64) -> HostStatusDto {
        {
            let mut guard = self.state.write().unwrap();
            guard.invite = Some(create_invite(ttl_ms));
        }
        self.status()
    }

    pub fn set_pairing_mode(&self, mode: PairingMode) -> HostStatusDto {
        {
            let mut guard = self.state.write().unwrap();
            guard.pairing_mode = mode;
        }
        self.status()
    }

    pub fn approve_pending_enrollment(&self, request_id: &str) -> Result<HostStatusDto, String> {
        {
            let mut guard = self.state.write().unwrap();
            let now_ms = Utc::now().timestamp_millis();
            let idx = guard
                .pending_enrollments
                .iter()
                .position(|p| p.request_id == request_id)
                .ok_or_else(|| "Pending enrollment not found".to_string())?;
            if guard.pending_enrollments[idx].status != "pending" {
                return Err("Enrollment request is no longer pending".to_string());
            }
            if now_ms >= guard.pending_enrollments[idx].expires_at_ms {
                guard.pending_enrollments[idx].status = "expired".to_string();
                return Err("Enrollment request expired".to_string());
            }

            let secret = random_token(32);
            let salt = random_token(16);
            let token_hash = hash_salted(&salt, &secret);
            let dev_name = guard.pending_enrollments[idx].device_name.clone();
            let platform = guard.pending_enrollments[idx].platform.clone();
            let install_id = guard.pending_enrollments[idx].client_installation_id.clone();

            let device_id = issue_or_update_device(
                &mut guard.identity,
                dev_name,
                platform,
                install_id,
                salt,
                token_hash,
            );
            guard.pending_enrollments[idx].status = "approved".to_string();
            guard.pending_enrollments[idx].issued_device_id = Some(device_id);
            guard.pending_enrollments[idx].issued_device_token = Some(secret);
            save_identity(&guard.identity_path, &guard.identity).map_err(|e| e.to_string())?;
        }
        Ok(self.status())
    }

    pub fn reject_pending_enrollment(&self, request_id: &str) -> Result<HostStatusDto, String> {
        {
            let mut guard = self.state.write().unwrap();
            let req = guard
                .pending_enrollments
                .iter_mut()
                .find(|p| p.request_id == request_id)
                .ok_or_else(|| "Pending enrollment not found".to_string())?;
            req.status = "rejected".to_string();
        }
        Ok(self.status())
    }

    pub fn revoke_device(&self, device_id: &str) -> Result<HostStatusDto, String> {
        {
            let mut guard = self.state.write().unwrap();
            let dev = guard
                .identity
                .devices
                .iter_mut()
                .find(|d| d.device_id == device_id)
                .ok_or_else(|| format!("Device not found: {device_id}"))?;
            dev.auth_state = "revoked".to_string();
            dev.revoked_at = Some(Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true));
            guard.streams.abort_device_streams(device_id);
            save_identity(&guard.identity_path, &guard.identity).map_err(|e| e.to_string())?;
        }
        Ok(self.status())
    }

    pub async fn stop(mut self) {
        let _ = self.shutdown_tx.send(true);
        if let Some(mdns) = self.mdns.lock().unwrap().take() {
            mdns.stop();
        }
        if let Some(h) = self.task_handle.take() {
            h.abort();
            let _ = h.await;
        }
    }
}

fn refresh_network_endpoints_inner(
    state: &Arc<RwLock<HostInner>>,
    tls_acceptor: &Arc<RwLock<TlsAcceptor>>,
    mdns: &Arc<std::sync::Mutex<Option<MdnsAdvertiser>>>,
    raw_lan_ips: Vec<String>,
) -> Result<NetworkRefreshOutcome, String> {
    let normalized_ips: Vec<String> = {
        let mut out = Vec::new();
        for ip in raw_lan_ips {
            let trimmed = ip.trim().to_string();
            if !trimmed.is_empty() && !out.contains(&trimmed) {
                out.push(trimmed);
            }
        }
        if out.is_empty() {
            out.push("127.0.0.1".to_string());
        }
        out
    };

    let mut guard = state.write().unwrap();
    let endpoints_changed = guard.lan_ips != normalized_ips;
    let now_unix = Utc::now().timestamp();
    let health = evaluate_certificate_health(&guard.identity, &normalized_ips, now_unix)
        .map_err(|e| format!("Identity validation error: {e}"))?;

    let mut cert_renewed = false;
    if !health.healthy {
        let key_pair = KeyPair::from_pem(&guard.identity.key_pem)
            .map_err(|e| format!("Corrupt host keyPair: {e}"))?;
        let new_cert_pem = issue_certificate_for_keypair(
            &guard.identity.host_id,
            &key_pair,
            &normalized_ips,
            now_unix,
        )
        .map_err(|e| format!("Certificate renewal error: {e}"))?;
        let new_tls = build_tls_config(&new_cert_pem, &guard.identity.key_pem)?;
        let (new_san_ips, new_not_after) = extract_cert_diag(&new_cert_pem);

        guard.identity.cert_pem = new_cert_pem;
        guard.cert_san_ips = new_san_ips;
        guard.cert_not_after = new_not_after;
        guard.cert_renewed_count += 1;
        save_identity(&guard.identity_path, &guard.identity).map_err(|e| e.to_string())?;
        *tls_acceptor.write().unwrap() = TlsAcceptor::from(Arc::new(new_tls));
        cert_renewed = true;
    }

    if endpoints_changed {
        guard.lan_ips = normalized_ips.clone();
    }

    let cert_san_ips = guard.cert_san_ips.clone();
    let lan_ips = guard.lan_ips.clone();
    drop(guard);

    let mut mdns_updated = false;
    if endpoints_changed || cert_renewed {
        if let Some(adv) = mdns.lock().unwrap().as_mut() {
            if adv.update_endpoints(&lan_ips).is_ok() {
                mdns_updated = true;
            }
        }
    }

    Ok(NetworkRefreshOutcome {
        endpoints_changed,
        cert_renewed,
        mdns_updated,
        lan_ips,
        cert_san_ips,
    })
}

fn build_tls_config(cert_pem: &str, key_pem: &str) -> Result<rustls::ServerConfig, String> {
    let certs: Vec<CertificateDer<'static>> =
        rustls_pemfile_certs(cert_pem.as_bytes()).map_err(|e| format!("cert parse: {e}"))?;
    let key = rustls_pemfile_key(key_pem.as_bytes()).map_err(|e| format!("key parse: {e}"))?;
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    rustls::ServerConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .map_err(|e| e.to_string())?
        .with_no_client_auth()
        .with_single_cert(certs, key)
        .map_err(|e| e.to_string())
}

fn rustls_pemfile_certs(pem: &[u8]) -> Result<Vec<CertificateDer<'static>>, String> {
    let text = std::str::from_utf8(pem).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    let mut in_block = false;
    let mut b64 = String::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed == "-----BEGIN CERTIFICATE-----" {
            in_block = true;
            b64.clear();
        } else if trimmed == "-----END CERTIFICATE-----" {
            in_block = false;
            use base64::Engine as _;
            let der = base64::engine::general_purpose::STANDARD
                .decode(b64.as_bytes())
                .map_err(|e| e.to_string())?;
            out.push(CertificateDer::from(der));
        } else if in_block {
            b64.push_str(trimmed);
        }
    }
    if out.is_empty() {
        return Err("No certificate found in PEM".to_string());
    }
    Ok(out)
}

fn rustls_pemfile_key(pem: &[u8]) -> Result<PrivateKeyDer<'static>, String> {
    let text = std::str::from_utf8(pem).map_err(|e| e.to_string())?;
    let mut in_block = false;
    let mut b64 = String::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("-----BEGIN ") && trimmed.ends_with("PRIVATE KEY-----") {
            in_block = true;
            b64.clear();
        } else if trimmed.starts_with("-----END ") && trimmed.ends_with("PRIVATE KEY-----") {
            use base64::Engine as _;
            let der = base64::engine::general_purpose::STANDARD
                .decode(b64.as_bytes())
                .map_err(|e| e.to_string())?;
            return PrivateKeyDer::try_from(der).map_err(|e| e.to_string());
        } else if in_block {
            b64.push_str(trimmed);
        }
    }
    Err("No private key found in PEM".to_string())
}

async fn lan_only_middleware(
    req: Request<Body>,
    next: Next,
) -> Response {
    if let Some(ConnectInfo(addr)) = req.extensions().get::<ConnectInfo<SocketAddr>>() {
        if !is_private_or_loopback(addr.ip()) {
            return json_error(
                StatusCode::FORBIDDEN,
                "WAN_ACCESS_FROZEN",
                "Only private LAN or loopback peers are permitted",
            );
        }
    }
    next.run(req).await
}

fn build_router(state: Arc<RwLock<HostInner>>) -> Router {
    Router::new()
        .route("/api/v1/capabilities", get(handle_capabilities))
        .route("/api/v1/enrollment/requests", post(handle_enroll))
        .route(
            "/api/v1/enrollment/requests/{request_id}",
            get(handle_poll_enrollment),
        )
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
        .route("/api/v1/moments", get(handle_list_moments))
        .route("/api/v1/moments/sync", post(handle_sync_moments))
        .route("/api/v1/stream/{track_id}", get(handle_stream).head(handle_stream))
        .fallback(handle_not_found)
        .layer(middleware::from_fn(lan_only_middleware))
        .layer(ConcurrencyLimitLayer::new(64))
        .with_state(state)
}

async fn handle_capabilities(State(state): State<Arc<RwLock<HostInner>>>) -> Response {
    let mut guard = state.write().unwrap();
    let now_ms = Utc::now().timestamp_millis();
    let enrollment_open = guard.pairing_mode == PairingMode::ManualApproval
        || guard
            .invite
            .as_ref()
            .is_some_and(|i| !i.used && now_ms < i.expires_at_ms);
    let body = serde_json::json!({
        "apiVersion": 2,
        "protocolVersion": 1,
        "features": {
            "hostShuffle": true,
            "hostRecommendation": true,
            "persistentDeviceIdentity": true,
            "trackWaveform": true,
            "remoteAccess": false,
            "manualApproval": guard.pairing_mode == PairingMode::ManualApproval,
        },
        "minSupportedApiVersion": "1",
        "appName": "NỐT",
        "appVersion": "2.0.0-m05",
        "hostId": guard.identity.host_id,
        "hostDisplayName": guard.identity.display_name,
        "hostFingerprintSha256": guard.identity.fingerprint_sha256,
        "shortFingerprint": guard.identity.short_fingerprint,
        "supportedTransports": ["lan-direct"],
        "authRequired": true,
        "enrollmentOpen": enrollment_open,
        "directStreamOnly": true
    });
    guard.record_audit("GET", "/api/v1/capabilities", 200, None);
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
    peer: Option<axum::Extension<ConnectInfo<SocketAddr>>>,
    Json(req): Json<EnrollRequest>,
) -> Response {
    let mut guard = state.write().unwrap();
    let now_ms = Utc::now().timestamp_millis();
    let rate_key = peer
        .map(|axum::Extension(ConnectInfo(a))| a.ip().to_string())
        .unwrap_or_else(|| "local".to_string());

    if let Some(retry_after) = guard.rate_limiter.check_locked(&rate_key, now_ms) {
        guard.record_audit("POST", "/api/v1/enrollment/requests", 429, None);
        let mut resp = json_error(
            StatusCode::TOO_MANY_REQUESTS,
            "RATE_LIMITED",
            "Too many failed pairing attempts",
        );
        if let Ok(v) = retry_after.to_string().parse() {
            resp.headers_mut().insert(header::RETRY_AFTER, v);
        }
        return resp;
    }

    if req.client_nonce.trim().len() < 8 {
        guard.record_audit("POST", "/api/v1/enrollment/requests", 400, None);
        return json_error(StatusCode::BAD_REQUEST, "INVALID_NONCE", "Nonce too short");
    }
    if guard.used_nonces.contains(&req.client_nonce) {
        guard.record_audit("POST", "/api/v1/enrollment/requests", 409, None);
        return json_error(StatusCode::CONFLICT, "REPLAY_DETECTED", "Nonce already used");
    }
    guard.used_nonces.insert(req.client_nonce.clone());

    if guard.pairing_mode == PairingMode::ManualApproval {
        let request_id = format!("enr-{}", Uuid::new_v4());
        let (poll_token, poll_salt) = issue_poll_token();
        let poll_hash = hash_salted(&poll_salt, &poll_token);
        guard.pending_enrollments.push(PendingEnrollment {
            request_id: request_id.clone(),
            poll_token_salt: poll_salt,
            poll_token_hash: poll_hash,
            device_name: req.device_name,
            platform: req.platform,
            client_installation_id: req.client_installation_id,
            status: "pending".to_string(),
            created_at_ms: now_ms,
            expires_at_ms: now_ms + 120_000,
            issued_device_id: None,
            issued_device_token: None,
        });
        guard.rate_limiter.clear(&rate_key);
        guard.record_audit("POST", "/api/v1/enrollment/requests", 202, None);
        return json_status(
            StatusCode::ACCEPTED,
            serde_json::json!({
                "status": "pending",
                "requestId": request_id,
                "pollToken": poll_token,
                "deviceToken": "",
            }),
        );
    }

    let normalized_invite = req.invite_code.trim().to_ascii_uppercase();
    let invite_status = match &guard.invite {
        Some(inv) if now_ms >= inv.expires_at_ms => Err((StatusCode::GONE, "ENROLLMENT_EXPIRED", "Invite code expired")),
        Some(inv) if !inv.used && constant_time_eq(inv.code.as_bytes(), normalized_invite.as_bytes()) => Ok(()),
        _ => Err((StatusCode::UNAUTHORIZED, "INVALID_INVITE", "Invalid or already used invite code")),
    };
    if let Err((status, code, msg)) = invite_status {
        if status == StatusCode::UNAUTHORIZED {
            guard.rate_limiter.record_failure(&rate_key, now_ms);
        }
        guard.record_audit("POST", "/api/v1/enrollment/requests", status.as_u16(), None);
        return json_error(status, code, msg);
    }

    guard.rate_limiter.clear(&rate_key);
    if let Some(inv) = &mut guard.invite {
        inv.used = true;
    }

    let secret = random_token(32);
    let salt = random_token(16);
    let token_hash = hash_salted(&salt, &secret);
    let device_id = issue_or_update_device(
        &mut guard.identity,
        req.device_name,
        req.platform,
        req.client_installation_id,
        salt,
        token_hash,
    );
    let _ = save_identity(&guard.identity_path, &guard.identity);
    let request_id = format!("enr-{}", Uuid::new_v4());
    guard.record_audit("POST", "/api/v1/enrollment/requests", 200, Some(device_id.clone()));

    json_ok(serde_json::json!({
        "status": "approved",
        "requestId": request_id,
        "pollToken": "",
        "deviceId": device_id,
        "deviceToken": secret,
        "hostId": guard.identity.host_id,
        "hostDisplayName": guard.identity.display_name,
    }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PollQuery {
    poll_token: Option<String>,
}

async fn handle_poll_enrollment(
    State(state): State<Arc<RwLock<HostInner>>>,
    AxumPath(request_id): AxumPath<String>,
    Query(query): Query<PollQuery>,
) -> Response {
    let mut guard = state.write().unwrap();
    let now_ms = Utc::now().timestamp_millis();
    let poll_token = query.poll_token.unwrap_or_default();
    let Some(req) = guard
        .pending_enrollments
        .iter_mut()
        .find(|p| p.request_id == request_id)
    else {
        return json_error(StatusCode::NOT_FOUND, "REQUEST_NOT_FOUND", "Enrollment request not found");
    };
    let expected = hash_salted(&req.poll_token_salt, &poll_token);
    if !constant_time_eq(expected.as_bytes(), req.poll_token_hash.as_bytes()) {
        return json_error(StatusCode::UNAUTHORIZED, "INVALID_POLL_TOKEN", "Invalid poll token");
    }
    if req.status == "pending" && now_ms >= req.expires_at_ms {
        req.status = "expired".to_string();
    }
    let body = serde_json::json!({
        "status": req.status,
        "requestId": req.request_id,
        "deviceId": req.issued_device_id,
        "deviceToken": req.issued_device_token.as_deref().unwrap_or(""),
    });
    json_ok(body)
}

async fn handle_disconnect(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    guard.record_audit("POST", "/api/v1/auth/disconnect", 200, Some(auth.device_id.clone()));
    let _ = save_identity(&guard.identity_path, &guard.identity);
    json_ok(serde_json::json!({
        "ok": true,
        "disconnected": true,
        "deviceId": auth.device_id,
    }))
}

async fn handle_rotate_token(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    let new_secret = random_token(32);
    let new_salt = random_token(16);
    let new_hash = hash_salted(&new_salt, &new_secret);
    let grace_exp_ms = Utc::now().timestamp_millis() + 60_000;
    if let Some(dev) = guard
        .identity
        .devices
        .iter_mut()
        .find(|d| d.device_id == auth.device_id)
    {
        dev.previous_token_salt = Some(dev.token_salt.clone());
        dev.previous_token_hash = Some(dev.token_hash.clone());
        dev.previous_token_expires_at_ms = Some(grace_exp_ms);
        dev.token_salt = new_salt;
        dev.token_hash = new_hash;
    }
    let _ = save_identity(&guard.identity_path, &guard.identity);
    guard.record_audit("POST", "/api/v1/auth/rotate-token", 200, Some(auth.device_id.clone()));
    json_ok(serde_json::json!({
        "ok": true,
        "deviceId": auth.device_id,
        "deviceToken": new_secret,
        "graceWindowSeconds": 60,
    }))
}

async fn handle_remote_provision(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    guard.record_audit("POST", "/api/v1/remote/provision", 200, Some(auth.device_id));
    json_ok(serde_json::json!({
        "ok": false,
        "remoteEnabled": false,
        "reason": "WAN_FEATURE_FROZEN",
        "message": "Remote WAN access is frozen in M05; LAN Direct only."
    }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PageParams {
    offset: Option<usize>,
    limit: Option<usize>,
    q: Option<String>,
}

async fn handle_library_summary(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    let catalog = guard.catalog.clone();
    guard.record_audit("GET", "/api/v1/library/summary", 200, Some(auth.device_id));
    drop(guard);

    let summary = catalog.summary();
    json_ok(serde_json::json!({
        "totalTracks": summary.total_tracks,
        "albumCount": summary.album_count,
        "artistCount": summary.artist_count,
        "losslessTracks": summary.lossless_tracks,
        "hiResTracks": summary.hi_res_tracks,
        "catalogRevision": "m05-rust-host-rev-1"
    }))
}

async fn handle_library_tracks(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Query(params): Query<PageParams>,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    let catalog = guard.catalog.clone();
    guard.record_audit("GET", "/api/v1/library/tracks", 200, Some(auth.device_id));
    drop(guard);

    let offset = params.offset.unwrap_or(0);
    let limit = params.limit.unwrap_or(100).clamp(1, 200);
    let (tracks, total) = catalog.list_tracks(params.q.as_deref(), offset, limit);
    let items: Vec<serde_json::Value> = tracks.iter().map(|t| t.to_wire_dto()).collect();
    let has_more = offset + items.len() < total;
    json_ok(serde_json::json!({
        "items": items,
        "total": total,
        "offset": offset,
        "limit": limit,
        "hasMore": has_more,
        "catalogRevision": "m05-rust-host-rev-1"
    }))
}

async fn handle_library_track_by_id(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    AxumPath(track_id): AxumPath<String>,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    let catalog = guard.catalog.clone();
    guard.record_audit(
        "GET",
        &format!("/api/v1/library/tracks/{track_id}"),
        200,
        Some(auth.device_id),
    );
    drop(guard);

    match catalog.get_track(&track_id) {
        Some(track) => json_ok(track.to_wire_dto()),
        None => json_error(StatusCode::NOT_FOUND, "TRACK_NOT_FOUND", "Track not found"),
    }
}

async fn handle_library_albums(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Query(params): Query<PageParams>,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    let catalog = guard.catalog.clone();
    guard.record_audit("GET", "/api/v1/library/albums", 200, Some(auth.device_id));
    drop(guard);

    let offset = params.offset.unwrap_or(0);
    let limit = params.limit.unwrap_or(100).clamp(1, 200);
    let (items, total) = catalog.list_albums(offset, limit);
    let has_more = offset + items.len() < total;
    json_ok(serde_json::json!({
        "items": items,
        "total": total,
        "offset": offset,
        "limit": limit,
        "hasMore": has_more,
        "catalogRevision": "m05-rust-host-rev-1"
    }))
}

async fn handle_library_artists(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Query(params): Query<PageParams>,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    let catalog = guard.catalog.clone();
    guard.record_audit("GET", "/api/v1/library/artists", 200, Some(auth.device_id));
    drop(guard);

    let offset = params.offset.unwrap_or(0);
    let limit = params.limit.unwrap_or(100).clamp(1, 200);
    let (items, total) = catalog.list_artists(offset, limit);
    let has_more = offset + items.len() < total;
    json_ok(serde_json::json!({
        "items": items,
        "total": total,
        "offset": offset,
        "limit": limit,
        "hasMore": has_more,
        "catalogRevision": "m05-rust-host-rev-1"
    }))
}

static MEDIA_DECODE_SEMAPHORE: std::sync::OnceLock<tokio::sync::Semaphore> = std::sync::OnceLock::new();

fn media_decode_semaphore() -> &'static tokio::sync::Semaphore {
    MEDIA_DECODE_SEMAPHORE.get_or_init(|| tokio::sync::Semaphore::new(2))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArtworkQuery {
    size: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WaveformQuery {
    bins: Option<usize>,
}

async fn handle_track_artwork(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    AxumPath(track_id): AxumPath<String>,
    Query(query): Query<ArtworkQuery>,
) -> Response {
    let catalog = {
        let mut guard = state.write().unwrap();
        let auth = match authenticate_bearer(&headers, &mut guard.identity) {
            Ok(a) => a,
            Err(resp) => return resp,
        };
        let catalog = guard.catalog.clone();
        guard.record_audit(
            "GET",
            &format!("/api/v1/library/tracks/{track_id}/artwork"),
            200,
            Some(auth.device_id),
        );
        catalog
    };

    let is_thumb = query
        .size
        .as_deref()
        .is_some_and(|s| s.eq_ignore_ascii_case("thumb"));
    let tid = track_id.clone();
    let _permit = media_decode_semaphore().acquire().await.ok();
    let variant = tokio::task::spawn_blocking(move || catalog.get_artwork_variant(&tid, is_thumb))
        .await
        .ok()
        .flatten();

    match variant {
        Some((bytes, mime, etag)) => {
            let quoted_etag = format!("\"{etag}\"");
            let inm = headers
                .get(header::IF_NONE_MATCH)
                .and_then(|v| v.to_str().ok())
                .map(str::trim);
            if inm.is_some_and(|v| v == quoted_etag || v.trim_matches('"') == etag) {
                return Response::builder()
                    .status(StatusCode::NOT_MODIFIED)
                    .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                    .header(header::ETAG, &quoted_etag)
                    .header(header::CACHE_CONTROL, "private, max-age=86400")
                    .body(Body::empty())
                    .unwrap();
            }
            Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, mime)
                .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                .header(header::ETAG, &quoted_etag)
                .header(header::CACHE_CONTROL, "private, max-age=86400")
                .header("x-not-artwork-size", if is_thumb { "thumb" } else { "full" })
                .body(Body::from(bytes))
                .unwrap()
        }
        None => json_error(StatusCode::NOT_FOUND, "ARTWORK_NOT_FOUND", "No embedded artwork"),
    }
}

async fn handle_track_lyrics(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    AxumPath(track_id): AxumPath<String>,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    let catalog = guard.catalog.clone();
    guard.record_audit(
        "GET",
        &format!("/api/v1/library/tracks/{track_id}/lyrics"),
        200,
        Some(auth.device_id),
    );
    drop(guard);

    match catalog.get_lyrics(&track_id) {
        Some(lyrics) => json_ok(serde_json::json!({
            "trackId": lyrics.track_id,
            "format": lyrics.format,
            "content": lyrics.content,
            "lyrics": lyrics.content,
            "rawContent": lyrics.content,
        })),
        None => json_error(StatusCode::NOT_FOUND, "LYRICS_NOT_FOUND", "No lyrics available"),
    }
}

async fn handle_track_waveform(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    AxumPath(track_id): AxumPath<String>,
    Query(query): Query<WaveformQuery>,
) -> Response {
    let catalog = {
        let mut guard = state.write().unwrap();
        let auth = match authenticate_bearer(&headers, &mut guard.identity) {
            Ok(a) => a,
            Err(resp) => return resp,
        };
        let catalog = guard.catalog.clone();
        guard.record_audit(
            "GET",
            &format!("/api/v1/library/tracks/{track_id}/waveform"),
            200,
            Some(auth.device_id),
        );
        catalog
    };

    let bins = query.bins.unwrap_or(240).clamp(64, 360);
    let tid = track_id.clone();
    let _permit = media_decode_semaphore().acquire().await.ok();
    let peaks_opt = tokio::task::spawn_blocking(move || catalog.get_waveform(&tid, bins))
        .await
        .ok()
        .flatten();

    match peaks_opt {
        Some(peaks) => Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::CACHE_CONTROL, "private, max-age=86400")
            .body(Body::from(
                serde_json::json!({
                    "ok": true,
                    "trackId": track_id,
                    "bins": peaks.len(),
                    "peaks": peaks,
                    "source": "not-audio-pure-rust"
                })
                .to_string(),
            ))
            .unwrap(),
        None => json_error(StatusCode::NOT_FOUND, "WAVEFORM_NOT_FOUND", "Unable to compute waveform"),
    }
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct ShuffleRequest {
    seed_track_id: Option<String>,
    limit: Option<usize>,
    exclude_track_ids: Option<Vec<String>>,
}

async fn handle_playback_shuffle(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    body: Option<Json<ShuffleRequest>>,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    let catalog = guard.catalog.clone();
    guard.record_audit("POST", "/api/v1/playback/shuffle", 200, Some(auth.device_id));
    drop(guard);

    let req = body.map(|b| b.0).unwrap_or_default();
    let limit = req.limit.unwrap_or(25).clamp(1, 200);
    let exclude: HashSet<String> = req.exclude_track_ids.unwrap_or_default().into_iter().collect();
    let (all_tracks, _) = catalog.list_tracks(None, 0, 5000);
    let mut candidates: Vec<_> = all_tracks
        .into_iter()
        .filter(|t| !exclude.contains(&t.track_id) && req.seed_track_id.as_deref() != Some(&t.track_id))
        .collect();
    // Deterministic-friendly shuffle using rand::seq::SliceRandom
    use rand::seq::SliceRandom;
    let mut rng = rand::thread_rng();
    candidates.shuffle(&mut rng);
    candidates.truncate(limit);

    let items: Vec<serde_json::Value> = candidates.iter().map(|t| t.to_wire_dto()).collect();
    let track_ids: Vec<String> = candidates.iter().map(|t| t.track_id.clone()).collect();
    json_ok(serde_json::json!({
        "ok": true,
        "items": items,
        "trackIds": track_ids,
        "total": items.len(),
        "source": "host-shuffle-independent"
    }))
}

async fn handle_playback_session(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Json(_payload): Json<serde_json::Value>,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    guard.record_audit("POST", "/api/v1/playback/session", 200, Some(auth.device_id));
    json_ok(serde_json::json!({ "ok": true, "accepted": true }))
}

async fn handle_stream(
    State(state): State<Arc<RwLock<HostInner>>>,
    method: Method,
    headers: HeaderMap,
    AxumPath(track_id): AxumPath<String>,
) -> Response {
    let (device_id, catalog, cancel_rx) = {
        let mut guard = state.write().unwrap();
        let auth = match authenticate_bearer(&headers, &mut guard.identity) {
            Ok(a) => a,
            Err(resp) => return resp,
        };
        let cancel_rx = guard.streams.subscribe_device(&auth.device_id);
        let catalog = guard.catalog.clone();
        guard.record_audit(
            method.as_str(),
            &format!("/api/v1/stream/{track_id}"),
            200,
            Some(auth.device_id.clone()),
        );
        (auth.device_id, catalog, cancel_rx)
    };
    let _ = device_id;
    let Some(track) = catalog.get_track(&track_id) else {
        return json_error(StatusCode::NOT_FOUND, "TRACK_NOT_FOUND", "Track not found");
    };
    stream_file_response(&method, &headers, &track.file_path, cancel_rx).await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MomentsQueryParams {
    track_id: Option<String>,
    since_revision: Option<i64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MomentsSyncPayload {
    items: Vec<HostMomentRecord>,
}

async fn handle_list_moments(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Query(params): Query<MomentsQueryParams>,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    if !guard.moments_mvp_enabled {
        guard.record_audit("GET", "/api/v1/moments", 403, Some(auth.device_id));
        return json_error(
            StatusCode::FORBIDDEN,
            "FEATURE_DISABLED",
            "NỐT Moments MVP is disabled on this Host.",
        );
    }
    let min_rev = params.since_revision.unwrap_or(0);
    let mut items: Vec<HostMomentRecord> = guard
        .moments
        .values()
        .filter(|m| {
            m.revision >= min_rev
                && params
                    .track_id
                    .as_deref()
                    .is_none_or(|tid| m.track_id == tid)
        })
        .cloned()
        .collect();
    items.sort_by_key(|m| m.timestamp_ms);
    guard.record_audit("GET", "/api/v1/moments", 200, Some(auth.device_id));
    json_ok(serde_json::json!({ "items": items }))
}

async fn handle_sync_moments(
    State(state): State<Arc<RwLock<HostInner>>>,
    headers: HeaderMap,
    Json(payload): Json<MomentsSyncPayload>,
) -> Response {
    let mut guard = state.write().unwrap();
    let auth = match authenticate_bearer(&headers, &mut guard.identity) {
        Ok(a) => a,
        Err(resp) => return resp,
    };
    if !guard.moments_mvp_enabled {
        guard.record_audit("POST", "/api/v1/moments/sync", 403, Some(auth.device_id));
        return json_error(
            StatusCode::FORBIDDEN,
            "FEATURE_DISABLED",
            "NỐT Moments MVP is disabled on this Host.",
        );
    }
    for item in payload.items {
        if item.id.trim().is_empty() || item.recording_identity.trim().is_empty() || item.timestamp_ms < 0 {
            continue;
        }
        match guard.moments.get(&item.id) {
            None => {
                guard.moments.insert(item.id.clone(), item);
            }
            Some(cur) => {
                if cur.deleted_at.is_some() && item.deleted_at.is_none() && item.revision <= cur.revision {
                    continue;
                }
                let wins = item.revision > cur.revision
                    || (item.revision == cur.revision && item.deleted_at.is_some() && cur.deleted_at.is_none())
                    || (item.revision == cur.revision && item.updated_at > cur.updated_at);
                if wins {
                    guard.moments.insert(item.id.clone(), item);
                }
            }
        }
    }
    let mut all: Vec<HostMomentRecord> = guard.moments.values().cloned().collect();
    all.sort_by_key(|m| m.timestamp_ms);
    guard.record_audit("POST", "/api/v1/moments/sync", 200, Some(auth.device_id));
    json_ok(serde_json::json!({ "items": all }))
}

async fn handle_not_found() -> Response {
    json_error(StatusCode::NOT_FOUND, "NOT_FOUND", "Unknown Connect API route")
}
