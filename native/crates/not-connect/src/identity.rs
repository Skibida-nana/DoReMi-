use std::{
    fs,
    path::{Path, PathBuf},
};

use chrono::{SecondsFormat, Utc};
use rcgen::{
    CertificateParams, DistinguishedName, DnType, KeyPair, PKCS_ECDSA_P256_SHA256, SanType,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::auth::{hex_lower, random_invite_code, random_token};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PairingMode {
    OneTimeInvite,
    ManualApproval,
}

impl Default for PairingMode {
    fn default() -> Self {
        Self::OneTimeInvite
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredDevice {
    pub device_id: String,
    pub client_installation_id: Option<String>,
    pub device_name: String,
    pub platform: String,
    pub auth_state: String, // "authorized" | "revoked"
    pub token_salt: String,
    pub token_hash: String,
    pub previous_token_salt: Option<String>,
    pub previous_token_hash: Option<String>,
    pub previous_token_expires_at_ms: Option<i64>,
    pub paired_at: String,
    pub last_seen_at: Option<String>,
    pub revoked_at: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostIdentity {
    pub host_id: String,
    pub display_name: String,
    pub created_at: String,
    pub cert_pem: String,
    pub key_pem: String,
    pub fingerprint_sha256: String,
    pub short_fingerprint: String,
    pub devices: Vec<StoredDevice>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InviteState {
    pub code: String,
    pub expires_at_ms: i64,
    pub used: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingEnrollment {
    pub request_id: String,
    pub poll_token_salt: String,
    pub poll_token_hash: String,
    pub device_name: String,
    pub platform: String,
    pub client_installation_id: Option<String>,
    pub status: String, // "pending" | "approved" | "rejected" | "expired"
    pub created_at_ms: i64,
    pub expires_at_ms: i64,
    pub issued_device_id: Option<String>,
    pub issued_device_token: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceSummaryDto {
    pub device_id: String,
    pub client_installation_id: Option<String>,
    pub device_name: String,
    pub platform: String,
    pub auth_state: String,
    pub paired_at: String,
    pub last_seen_at: Option<String>,
    pub revoked_at: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingEnrollmentDto {
    pub request_id: String,
    pub device_name: String,
    pub platform: String,
    pub client_installation_id: Option<String>,
    pub status: String,
    pub created_at_ms: i64,
    pub expires_at_ms: i64,
}

impl From<&StoredDevice> for DeviceSummaryDto {
    fn from(d: &StoredDevice) -> Self {
        Self {
            device_id: d.device_id.clone(),
            client_installation_id: d.client_installation_id.clone(),
            device_name: d.device_name.clone(),
            platform: d.platform.clone(),
            auth_state: d.auth_state.clone(),
            paired_at: d.paired_at.clone(),
            last_seen_at: d.last_seen_at.clone(),
            revoked_at: d.revoked_at.clone(),
        }
    }
}

impl From<&PendingEnrollment> for PendingEnrollmentDto {
    fn from(p: &PendingEnrollment) -> Self {
        Self {
            request_id: p.request_id.clone(),
            device_name: p.device_name.clone(),
            platform: p.platform.clone(),
            client_installation_id: p.client_installation_id.clone(),
            status: p.status.clone(),
            created_at_ms: p.created_at_ms,
            expires_at_ms: p.expires_at_ms,
        }
    }
}

#[derive(Debug, thiserror::Error)]
pub enum IdentityError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Certificate generation error: {0}")]
    Cert(String),
}

pub fn load_or_create_identity(
    identity_path: &Path,
    display_name: &str,
) -> Result<HostIdentity, IdentityError> {
    if identity_path.exists() {
        let raw = fs::read_to_string(identity_path)?;
        let mut parsed: HostIdentity = serde_json::from_str(&raw)?;
        if !display_name.trim().is_empty() && parsed.display_name != display_name {
            parsed.display_name = display_name.to_string();
            save_identity(identity_path, &parsed)?;
        }
        return Ok(parsed);
    }

    let host_id = Uuid::new_v4().to_string();
    let created_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);

    let key_pair = KeyPair::generate_for(&PKCS_ECDSA_P256_SHA256)
        .map_err(|e| IdentityError::Cert(e.to_string()))?;
    let mut params = CertificateParams::new(vec![
        "localhost".to_string(),
        "not-host.local".to_string(),
    ])
    .map_err(|e| IdentityError::Cert(e.to_string()))?;
    for fixed_ip in ["127.0.0.1", "10.0.2.2"] {
        if let Ok(ip) = fixed_ip.parse::<std::net::IpAddr>() {
            params.subject_alt_names.push(SanType::IpAddress(ip));
        }
    }
    for lan_ip in crate::discovery::list_lan_ipv4_addresses() {
        if let Ok(ip) = lan_ip.parse::<std::net::IpAddr>() {
            let san = SanType::IpAddress(ip);
            if !params.subject_alt_names.contains(&san) {
                params.subject_alt_names.push(san);
            }
        }
    }
    let mut dn = DistinguishedName::new();
    dn.push(DnType::CommonName, format!("NOT-Host-{}", &host_id[..8]));
    dn.push(DnType::OrganizationName, "NOT Private Music Ecosystem");
    params.distinguished_name = dn;
    let cert = params
        .self_signed(&key_pair)
        .map_err(|e| IdentityError::Cert(e.to_string()))?;

    let spki_der = key_pair.public_key_der();
    let spki_hash = Sha256::digest(&spki_der);
    let fingerprint_sha256 = hex_lower(&spki_hash);
    let short_fingerprint = fingerprint_sha256[..12].to_ascii_uppercase();

    let identity = HostIdentity {
        host_id,
        display_name: if display_name.trim().is_empty() {
            "NỐT Desktop Host".to_string()
        } else {
            display_name.to_string()
        },
        created_at,
        cert_pem: cert.pem(),
        key_pem: key_pair.serialize_pem(),
        fingerprint_sha256,
        short_fingerprint,
        devices: Vec::new(),
    };
    save_identity(identity_path, &identity)?;
    Ok(identity)
}

pub fn save_identity(identity_path: &Path, identity: &HostIdentity) -> Result<(), IdentityError> {
    if let Some(parent) = identity_path.parent() {
        fs::create_dir_all(parent)?;
    }
    let tmp: PathBuf = identity_path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(identity)?;
    fs::write(&tmp, json)?;
    fs::rename(&tmp, identity_path)?;
    Ok(())
}

pub fn create_invite(ttl_ms: i64) -> InviteState {
    InviteState {
        code: random_invite_code(),
        expires_at_ms: Utc::now().timestamp_millis() + ttl_ms.max(10_000),
        used: false,
    }
}

pub fn issue_or_update_device(
    identity: &mut HostIdentity,
    device_name: String,
    platform: String,
    client_installation_id: Option<String>,
    salt: String,
    token_hash: String,
) -> String {
    let now = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
    if let Some(install_id) = client_installation_id.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        if let Some(existing) = identity
            .devices
            .iter_mut()
            .find(|d| d.client_installation_id.as_deref() == Some(install_id))
        {
            existing.device_name = device_name;
            existing.platform = platform;
            existing.auth_state = "authorized".into();
            existing.previous_token_salt = None;
            existing.previous_token_hash = None;
            existing.previous_token_expires_at_ms = None;
            existing.token_salt = salt;
            existing.token_hash = token_hash;
            existing.revoked_at = None;
            existing.last_seen_at = Some(now);
            return existing.device_id.clone();
        }
    }

    let device_id = format!("dev-{}", Uuid::new_v4());
    identity.devices.push(StoredDevice {
        device_id: device_id.clone(),
        client_installation_id: client_installation_id.filter(|s| !s.trim().is_empty()),
        device_name,
        platform,
        auth_state: "authorized".into(),
        token_salt: salt,
        token_hash,
        previous_token_salt: None,
        previous_token_hash: None,
        previous_token_expires_at_ms: None,
        paired_at: now.clone(),
        last_seen_at: Some(now),
        revoked_at: None,
    });
    device_id
}

pub fn build_qr_payload(
    host_id: &str,
    display_name: &str,
    host_ip: &str,
    port: u16,
    fingerprint_sha256: &str,
    invite_code: Option<&str>,
    expires_at_ms: Option<i64>,
) -> serde_json::Value {
    serde_json::json!({
        "type": "not-connect-pair",
        "version": 1,
        "hostId": host_id,
        "hostDisplayName": display_name,
        "host": host_ip,
        "port": port,
        "baseUrl": format!("https://{host_ip}:{port}"),
        "spkiSha256": fingerprint_sha256,
        "inviteCode": invite_code,
        "expiresAtMs": expires_at_ms,
        "transport": "lan-direct",
    })
}

pub fn issue_poll_token() -> (String, String) {
    let raw = random_token(24);
    let salt = random_token(12);
    (raw, salt)
}
