use std::{
    collections::HashMap,
    net::{IpAddr, Ipv4Addr, Ipv6Addr},
};

use axum::{
    Json,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use chrono::Utc;
use rand::RngCore;
use sha2::{Digest, Sha256};

use crate::identity::HostIdentity;

pub fn random_token(byte_len: usize) -> String {
    let mut buf = vec![0u8; byte_len];
    rand::thread_rng().fill_bytes(&mut buf);
    URL_SAFE_NO_PAD.encode(buf)
}

pub fn random_invite_code() -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut rng = rand::thread_rng();
    let mut bytes = [0u8; 12];
    rng.fill_bytes(&mut bytes);
    let chars: Vec<char> = bytes
        .iter()
        .map(|b| ALPHABET[(*b as usize) % ALPHABET.len()] as char)
        .collect();
    format!(
        "{}-{}-{}",
        &chars[0..4].iter().collect::<String>(),
        &chars[4..8].iter().collect::<String>(),
        &chars[8..12].iter().collect::<String>(),
    )
}

pub fn hash_salted(salt: &str, secret: &str) -> String {
    let mut h = Sha256::new();
    h.update(salt.as_bytes());
    h.update(b":");
    h.update(secret.as_bytes());
    hex_lower(&h.finalize())
}

pub fn hex_lower(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn json_ok(value: serde_json::Value) -> Response {
    (StatusCode::OK, Json(value)).into_response()
}

pub fn json_status(status: StatusCode, value: serde_json::Value) -> Response {
    (status, Json(value)).into_response()
}

pub fn json_error(status: StatusCode, code: &str, message: &str) -> Response {
    let retryable = status.is_server_error() || status == StatusCode::TOO_MANY_REQUESTS;
    (
        status,
        Json(serde_json::json!({
            "code": code,
            "message": message,
            "retryable": retryable,
            "error": {
                "code": code,
                "message": message,
                "retryable": retryable,
            }
        })),
    )
        .into_response()
}

#[derive(Debug, Clone)]
pub struct AuthSuccess {
    pub device_id: String,
}

/// Validates Bearer token against persisted device records.
/// Fail-closed: revoked devices return 403 DEVICE_REVOKED; missing/unknown return 401.
/// Supports 60-second grace window on rotated tokens.
pub fn authenticate_bearer(
    headers: &HeaderMap,
    identity: &mut HostIdentity,
) -> Result<AuthSuccess, Response> {
    let auth_header = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let token = auth_header
        .strip_prefix("Bearer ")
        .or_else(|| auth_header.strip_prefix("bearer "))
        .map(str::trim)
        .unwrap_or("");
    if token.is_empty() {
        return Err(json_error(
            StatusCode::UNAUTHORIZED,
            "MISSING_TOKEN",
            "Authorization Bearer token required",
        ));
    }

    let now_ms = Utc::now().timestamp_millis();
    for dev in &mut identity.devices {
        let primary_match = constant_time_eq(
            hash_salted(&dev.token_salt, token).as_bytes(),
            dev.token_hash.as_bytes(),
        );
        let prev_match = match (
            &dev.previous_token_salt,
            &dev.previous_token_hash,
            dev.previous_token_expires_at_ms,
        ) {
            (Some(ps), Some(ph), Some(exp)) if now_ms <= exp => {
                constant_time_eq(hash_salted(ps, token).as_bytes(), ph.as_bytes())
            }
            _ => false,
        };
        if primary_match || prev_match {
            if dev.auth_state == "revoked" {
                return Err(json_error(
                    StatusCode::FORBIDDEN,
                    "DEVICE_REVOKED",
                    "Device access has been revoked by host",
                ));
            }
            dev.last_seen_at = Some(
                Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
            );
            return Ok(AuthSuccess {
                device_id: dev.device_id.clone(),
            });
        }
    }

    Err(json_error(
        StatusCode::UNAUTHORIZED,
        "INVALID_TOKEN",
        "Unknown or expired device token",
    ))
}

#[derive(Default)]
pub struct EnrollmentRateLimiter {
    entries: HashMap<String, RateEntry>,
}

struct RateEntry {
    failures: u32,
    window_start_ms: i64,
    locked_until_ms: i64,
}

impl EnrollmentRateLimiter {
    pub fn check_locked(&mut self, key: &str, now_ms: i64) -> Option<i64> {
        if let Some(entry) = self.entries.get(key) {
            if now_ms < entry.locked_until_ms {
                return Some(((entry.locked_until_ms - now_ms) / 1000).max(1));
            }
        }
        None
    }

    pub fn record_failure(&mut self, key: &str, now_ms: i64) {
        if self.entries.len() > 1024 {
            self.entries.retain(|_, v| now_ms - v.window_start_ms < 300_000);
        }
        let entry = self.entries.entry(key.to_string()).or_insert(RateEntry {
            failures: 0,
            window_start_ms: now_ms,
            locked_until_ms: 0,
        });
        if now_ms - entry.window_start_ms > 60_000 {
            entry.failures = 0;
            entry.window_start_ms = now_ms;
        }
        entry.failures += 1;
        if entry.failures >= 5 {
            entry.locked_until_ms = now_ms + 30_000;
        }
    }

    pub fn clear(&mut self, key: &str) {
        self.entries.remove(key);
    }
}

/// Strictly allows only RFC1918 private LAN, CGNAT/link-local, or loopback peers.
/// Public WAN IPs are rejected (WAN feature-freeze in M05).
pub fn is_private_or_loopback(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_private_or_loopback_v4(v4),
        IpAddr::V6(v6) => is_private_or_loopback_v6(v6),
    }
}

fn is_private_or_loopback_v4(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || (o[0] == 100 && (64..=127).contains(&o[1]))
}

fn is_private_or_loopback_v6(ip: Ipv6Addr) -> bool {
    if let Some(v4) = ip.to_ipv4_mapped() {
        return is_private_or_loopback_v4(v4);
    }
    ip.is_loopback()
        || ip.is_unique_local()
        || (ip.segments()[0] & 0xffc0) == 0xfe80
}
