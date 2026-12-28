use std::{
    fs,
    net::{IpAddr, Ipv4Addr, Ipv6Addr},
    path::{Path, PathBuf},
};

use base64::{Engine as _, engine::general_purpose::STANDARD as BASE64_STD};
use chrono::{DateTime, NaiveDate, SecondsFormat, Utc};
use rcgen::{
    CertificateParams, DistinguishedName, DnType, ExtendedKeyUsagePurpose, KeyPair,
    KeyUsagePurpose, PKCS_ECDSA_P256_SHA256, SanType,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::auth::{hex_lower, random_invite_code, random_token};

pub const CERT_VALIDITY_DAYS: i64 = 365;
pub const CERT_RENEW_BEFORE_DAYS: i64 = 30;
pub const CERT_MAX_ACCEPTABLE_SPAN_DAYS: i64 = 400;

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
    #[error("Corrupt or mismatched host private key: {0}")]
    CorruptKey(String),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct InspectedCert {
    pub not_before_unix: i64,
    pub not_after_unix: i64,
    pub spki_der: Vec<u8>,
    pub dns_sans: Vec<String>,
    pub ip_sans: Vec<IpAddr>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CertRenewalReason {
    MissingOrUnparseable,
    KeyMismatch,
    ExpiredOrNotYetValid,
    NearExpiry,
    UnboundedValiditySpan,
    MissingRequiredDnsSan(String),
    MissingRequiredIpSan(String),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CertHealthReport {
    pub healthy: bool,
    pub reasons: Vec<CertRenewalReason>,
    pub inspected: Option<InspectedCert>,
}

pub fn format_colon_fingerprint(hex64: &str) -> String {
    let clean: String = hex64
        .chars()
        .filter(|c| c.is_ascii_hexdigit())
        .collect::<String>()
        .to_ascii_uppercase();
    clean
        .as_bytes()
        .chunks(2)
        .filter_map(|c| std::str::from_utf8(c).ok())
        .collect::<Vec<_>>()
        .join(":")
}

fn decode_pem_block(pem: &str, begin_marker: &str, end_marker: &str) -> Result<Vec<u8>, String> {
    let mut in_block = false;
    let mut b64 = String::new();
    for line in pem.lines() {
        let trimmed = line.trim();
        if trimmed == begin_marker {
            in_block = true;
            b64.clear();
        } else if trimmed == end_marker {
            if in_block {
                return BASE64_STD.decode(b64.as_bytes()).map_err(|e| e.to_string());
            }
        } else if in_block {
            b64.push_str(trimmed);
        }
    }
    Err(format!("Missing PEM block {begin_marker}"))
}

fn read_der_tlv(input: &[u8]) -> Result<(u8, &[u8], &[u8], &[u8]), String> {
    if input.len() < 2 {
        return Err("Truncated DER TLV".into());
    }
    let tag = input[0];
    let len_byte = input[1];
    let (len, header_len) = if len_byte & 0x80 == 0 {
        (len_byte as usize, 2usize)
    } else {
        let num_bytes = (len_byte & 0x7f) as usize;
        if num_bytes == 0 || num_bytes > 4 || input.len() < 2 + num_bytes {
            return Err("Invalid DER length".into());
        }
        let mut val = 0usize;
        for &b in &input[2..2 + num_bytes] {
            val = (val << 8) | (b as usize);
        }
        (val, 2 + num_bytes)
    };
    let total = header_len
        .checked_add(len)
        .ok_or_else(|| "DER length overflow".to_string())?;
    if input.len() < total {
        return Err("DER value truncated".into());
    }
    Ok((tag, &input[..total], &input[header_len..total], &input[total..]))
}

fn parse_asn1_time_unix(tag: u8, bytes: &[u8]) -> Result<i64, String> {
    let s = std::str::from_utf8(bytes).map_err(|_| "Non-UTF8 ASN.1 time".to_string())?;
    let s = s.trim_end_matches('Z');
    let (year, rest) = if tag == 0x17 {
        // UTCTime: YYMMDDHHMMSS
        if s.len() < 12 {
            return Err("Invalid UTCTime".into());
        }
        let yy: i32 = s[0..2].parse().map_err(|_| "Invalid UTCTime year")?;
        let year = if yy >= 50 { 1900 + yy } else { 2000 + yy };
        (year, &s[2..])
    } else if tag == 0x18 {
        // GeneralizedTime: YYYYMMDDHHMMSS
        if s.len() < 14 {
            return Err("Invalid GeneralizedTime".into());
        }
        let year: i32 = s[0..4].parse().map_err(|_| "Invalid GeneralizedTime year")?;
        (year, &s[4..])
    } else {
        return Err(format!("Unexpected time tag 0x{tag:02x}"));
    };
    let month: u32 = rest[0..2].parse().map_err(|_| "Invalid month")?;
    let day: u32 = rest[2..4].parse().map_err(|_| "Invalid day")?;
    let hour: u32 = rest[4..6].parse().map_err(|_| "Invalid hour")?;
    let min: u32 = rest[6..8].parse().map_err(|_| "Invalid min")?;
    let sec: u32 = rest[8..10].parse().map_err(|_| "Invalid sec")?;
    let date = NaiveDate::from_ymd_opt(year, month, day).ok_or("Out-of-range date")?;
    let dt = date
        .and_hms_opt(hour, min, sec)
        .ok_or("Out-of-range time")?;
    Ok(dt.and_utc().timestamp())
}

pub fn inspect_certificate_pem(cert_pem: &str) -> Result<InspectedCert, IdentityError> {
    let der = decode_pem_block(
        cert_pem,
        "-----BEGIN CERTIFICATE-----",
        "-----END CERTIFICATE-----",
    )
    .map_err(IdentityError::Cert)?;
    let (tag, _, cert_body, _) = read_der_tlv(&der).map_err(IdentityError::Cert)?;
    if tag != 0x30 {
        return Err(IdentityError::Cert("Certificate root is not SEQUENCE".into()));
    }
    let (tbs_tag, _, mut tbs_rem, _) = read_der_tlv(cert_body).map_err(IdentityError::Cert)?;
    if tbs_tag != 0x30 {
        return Err(IdentityError::Cert("tbsCertificate is not SEQUENCE".into()));
    }

    // Optional [0] version
    if tbs_rem.first() == Some(&0xA0) {
        let (_, _, _, rest) = read_der_tlv(tbs_rem).map_err(IdentityError::Cert)?;
        tbs_rem = rest;
    }
    // serialNumber, signature, issuer
    for _ in 0..3 {
        let (_, _, _, rest) = read_der_tlv(tbs_rem).map_err(IdentityError::Cert)?;
        tbs_rem = rest;
    }
    // validity SEQUENCE { notBefore, notAfter }
    let (val_tag, _, val_body, rest) = read_der_tlv(tbs_rem).map_err(IdentityError::Cert)?;
    if val_tag != 0x30 {
        return Err(IdentityError::Cert("Validity is not SEQUENCE".into()));
    }
    tbs_rem = rest;
    let (nb_tag, _, nb_bytes, val_rest) = read_der_tlv(val_body).map_err(IdentityError::Cert)?;
    let (na_tag, _, na_bytes, _) = read_der_tlv(val_rest).map_err(IdentityError::Cert)?;
    let not_before_unix = parse_asn1_time_unix(nb_tag, nb_bytes).map_err(IdentityError::Cert)?;
    let not_after_unix = parse_asn1_time_unix(na_tag, na_bytes).map_err(IdentityError::Cert)?;

    // subject Name
    let (_, _, _, rest) = read_der_tlv(tbs_rem).map_err(IdentityError::Cert)?;
    tbs_rem = rest;

    // subjectPublicKeyInfo (full TLV)
    let (spki_tag, spki_tlv, _, mut ext_search) =
        read_der_tlv(tbs_rem).map_err(IdentityError::Cert)?;
    if spki_tag != 0x30 {
        return Err(IdentityError::Cert("SPKI is not SEQUENCE".into()));
    }
    let spki_der = spki_tlv.to_vec();

    // Scan optional [1], [2], and [3] Extensions
    let mut dns_sans = Vec::new();
    let mut ip_sans = Vec::new();
    while !ext_search.is_empty() {
        let (t, _, body, next) = read_der_tlv(ext_search).map_err(IdentityError::Cert)?;
        ext_search = next;
        if t == 0xA3 {
            let (seq_tag, _, mut exts_rem, _) = read_der_tlv(body).map_err(IdentityError::Cert)?;
            if seq_tag != 0x30 {
                continue;
            }
            while !exts_rem.is_empty() {
                let (ext_tag, _, mut ext_body, ext_next) =
                    read_der_tlv(exts_rem).map_err(IdentityError::Cert)?;
                exts_rem = ext_next;
                if ext_tag != 0x30 {
                    continue;
                }
                let (oid_tag, _, oid_bytes, after_oid) =
                    read_der_tlv(ext_body).map_err(IdentityError::Cert)?;
                ext_body = after_oid;
                if oid_tag == 0x06 && oid_bytes == [0x55, 0x1D, 0x11] {
                    // Skip optional critical BOOLEAN (0x01)
                    if ext_body.first() == Some(&0x01) {
                        let (_, _, _, r) = read_der_tlv(ext_body).map_err(IdentityError::Cert)?;
                        ext_body = r;
                    }
                    let (oct_tag, _, oct_bytes, _) =
                        read_der_tlv(ext_body).map_err(IdentityError::Cert)?;
                    if oct_tag == 0x04 {
                        let (gn_tag, _, mut gn_rem, _) =
                            read_der_tlv(oct_bytes).map_err(IdentityError::Cert)?;
                        if gn_tag == 0x30 {
                            while !gn_rem.is_empty() {
                                let (g_tag, _, g_val, g_next) =
                                    read_der_tlv(gn_rem).map_err(IdentityError::Cert)?;
                                gn_rem = g_next;
                                if g_tag == 0x82 {
                                    if let Ok(dns) = std::str::from_utf8(g_val) {
                                        dns_sans.push(dns.to_ascii_lowercase());
                                    }
                                } else if g_tag == 0x87 {
                                    if g_val.len() == 4 {
                                        ip_sans.push(IpAddr::V4(Ipv4Addr::new(
                                            g_val[0], g_val[1], g_val[2], g_val[3],
                                        )));
                                    } else if g_val.len() == 16 {
                                        let arr: [u8; 16] = g_val.try_into().unwrap();
                                        ip_sans.push(IpAddr::V6(Ipv6Addr::from(arr)));
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(InspectedCert {
        not_before_unix,
        not_after_unix,
        spki_der,
        dns_sans,
        ip_sans,
    })
}

pub fn evaluate_certificate_health(
    identity: &HostIdentity,
    required_lan_ips: &[String],
    now_unix: i64,
) -> Result<CertHealthReport, IdentityError> {
    let key_pair = KeyPair::from_pem(&identity.key_pem)
        .map_err(|e| IdentityError::CorruptKey(e.to_string()))?;
    let expected_spki_der = key_pair.public_key_der();
    let expected_fp = hex_lower(&Sha256::digest(&expected_spki_der));
    if !identity.fingerprint_sha256.is_empty()
        && !expected_fp.eq_ignore_ascii_case(&identity.fingerprint_sha256)
    {
        return Err(IdentityError::CorruptKey(
            "Stored keyPair SPKI fingerprint does not match host fingerprintSha256".into(),
        ));
    }

    let mut reasons = Vec::new();
    let inspected = match inspect_certificate_pem(&identity.cert_pem) {
        Ok(c) => c,
        Err(_) => {
            reasons.push(CertRenewalReason::MissingOrUnparseable);
            return Ok(CertHealthReport {
                healthy: false,
                reasons,
                inspected: None,
            });
        }
    };

    if inspected.spki_der != expected_spki_der {
        reasons.push(CertRenewalReason::KeyMismatch);
    }
    if now_unix < inspected.not_before_unix || now_unix >= inspected.not_after_unix {
        reasons.push(CertRenewalReason::ExpiredOrNotYetValid);
    } else if inspected.not_after_unix - now_unix < CERT_RENEW_BEFORE_DAYS * 86_400 {
        reasons.push(CertRenewalReason::NearExpiry);
    }
    if (inspected.not_after_unix - inspected.not_before_unix)
        > CERT_MAX_ACCEPTABLE_SPAN_DAYS * 86_400
    {
        reasons.push(CertRenewalReason::UnboundedValiditySpan);
    }

    for req_dns in ["localhost", "doremi.local", "not-host.local"] {
        if !inspected.dns_sans.iter().any(|d| d == req_dns) {
            reasons.push(CertRenewalReason::MissingRequiredDnsSan(req_dns.to_string()));
        }
    }

    let mut required_ips = vec!["127.0.0.1".to_string(), "10.0.2.2".to_string()];
    for ip in required_lan_ips {
        let trimmed = ip.trim();
        if !trimmed.is_empty() && !required_ips.iter().any(|x| x == trimmed) {
            required_ips.push(trimmed.to_string());
        }
    }
    for req_ip_str in required_ips {
        if let Ok(req_ip) = req_ip_str.parse::<IpAddr>()
            && !inspected.ip_sans.contains(&req_ip)
        {
            reasons.push(CertRenewalReason::MissingRequiredIpSan(req_ip_str));
        }
    }

    Ok(CertHealthReport {
        healthy: reasons.is_empty(),
        reasons,
        inspected: Some(inspected),
    })
}

pub fn issue_certificate_for_keypair(
    host_id: &str,
    key_pair: &KeyPair,
    lan_ips: &[String],
    now_unix: i64,
) -> Result<String, IdentityError> {
    let mut params = CertificateParams::new(vec![
        "localhost".to_string(),
        "doremi.local".to_string(),
        "not-host.local".to_string(),
    ])
    .map_err(|e| IdentityError::Cert(e.to_string()))?;

    let not_before = OffsetDateTime::from_unix_timestamp(now_unix - 300)
        .map_err(|e| IdentityError::Cert(e.to_string()))?;
    let not_after = OffsetDateTime::from_unix_timestamp(now_unix + CERT_VALIDITY_DAYS * 86_400)
        .map_err(|e| IdentityError::Cert(e.to_string()))?;
    params.not_before = not_before;
    params.not_after = not_after;
    params.key_usages = vec![
        KeyUsagePurpose::DigitalSignature,
        KeyUsagePurpose::KeyEncipherment,
    ];
    params.extended_key_usages = vec![ExtendedKeyUsagePurpose::ServerAuth];

    for fixed_ip in ["127.0.0.1", "10.0.2.2"] {
        if let Ok(ip) = fixed_ip.parse::<IpAddr>() {
            params.subject_alt_names.push(SanType::IpAddress(ip));
        }
    }
    for lan_ip in lan_ips {
        if let Ok(ip) = lan_ip.trim().parse::<IpAddr>() {
            let san = SanType::IpAddress(ip);
            if !params.subject_alt_names.contains(&san) {
                params.subject_alt_names.push(san);
            }
        }
    }

    let mut dn = DistinguishedName::new();
    let short = &host_id[..8.min(host_id.len())];
    dn.push(DnType::CommonName, format!("NOT-Host-{short}"));
    dn.push(DnType::OrganizationName, "NOT Private Music Ecosystem");
    params.distinguished_name = dn;

    let cert = params
        .self_signed(key_pair)
        .map_err(|e| IdentityError::Cert(e.to_string()))?;
    Ok(cert.pem())
}

pub fn load_or_create_identity(
    identity_path: &Path,
    display_name: &str,
) -> Result<HostIdentity, IdentityError> {
    let lan_ips = crate::discovery::list_lan_ipv4_addresses();
    load_or_create_identity_for_ips(identity_path, display_name, &lan_ips)
}

pub fn load_or_create_identity_for_ips(
    identity_path: &Path,
    display_name: &str,
    lan_ips: &[String],
) -> Result<HostIdentity, IdentityError> {
    let now_unix = Utc::now().timestamp();
    if identity_path.exists() {
        let raw = fs::read_to_string(identity_path)?;
        let mut parsed: HostIdentity = serde_json::from_str(&raw)?;
        let mut changed = false;

        if !display_name.trim().is_empty() && parsed.display_name != display_name {
            parsed.display_name = display_name.to_string();
            changed = true;
        }

        let health = evaluate_certificate_health(&parsed, lan_ips, now_unix)?;
        if !health.healthy {
            let key_pair = KeyPair::from_pem(&parsed.key_pem)
                .map_err(|e| IdentityError::CorruptKey(e.to_string()))?;
            parsed.cert_pem =
                issue_certificate_for_keypair(&parsed.host_id, &key_pair, lan_ips, now_unix)?;
            changed = true;
        }

        if changed {
            save_identity(identity_path, &parsed)?;
        }
        return Ok(parsed);
    }

    let host_id = Uuid::new_v4().to_string();
    let created_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
    let key_pair = KeyPair::generate_for(&PKCS_ECDSA_P256_SHA256)
        .map_err(|e| IdentityError::Cert(e.to_string()))?;
    let cert_pem = issue_certificate_for_keypair(&host_id, &key_pair, lan_ips, now_unix)?;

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
        cert_pem,
        key_pem: key_pair.serialize_pem(),
        fingerprint_sha256,
        short_fingerprint,
        devices: Vec::new(),
    };
    save_identity(identity_path, &identity)?;
    Ok(identity)
}

#[cfg(windows)]
fn apply_owner_only_acl(path: &Path) {
    use std::os::windows::ffi::OsStrExt;
    use windows::Win32::Foundation::{HLOCAL, LocalFree};
    use windows::Win32::Security::Authorization::{
        ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1, SE_FILE_OBJECT,
        SetNamedSecurityInfoW,
    };
    use windows::Win32::Security::{
        ACL, DACL_SECURITY_INFORMATION, GetSecurityDescriptorDacl, PSECURITY_DESCRIPTOR,
        PROTECTED_DACL_SECURITY_INFORMATION,
    };
    use windows::core::PCWSTR;

    let sddl: Vec<u16> = "D:P(A;;FA;;;OW)(A;;FA;;;SY)\0".encode_utf16().collect();
    let mut sd = PSECURITY_DESCRIPTOR::default();
    let ok = unsafe {
        ConvertStringSecurityDescriptorToSecurityDescriptorW(
            PCWSTR(sddl.as_ptr()),
            SDDL_REVISION_1,
            &mut sd,
            None,
        )
    };
    if ok.is_err() || sd.0.is_null() {
        return;
    }

    let mut dacl_present = false.into();
    let mut dacl: *mut ACL = std::ptr::null_mut();
    let mut dacl_defaulted = false.into();
    let got = unsafe {
        GetSecurityDescriptorDacl(sd, &mut dacl_present, &mut dacl, &mut dacl_defaulted)
    };
    if got.is_ok() && dacl_present.as_bool() {
        let wide_path: Vec<u16> = path
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let _ = unsafe {
            SetNamedSecurityInfoW(
                PCWSTR(wide_path.as_ptr()),
                SE_FILE_OBJECT,
                DACL_SECURITY_INFORMATION | PROTECTED_DACL_SECURITY_INFORMATION,
                None,
                None,
                Some(dacl),
                None,
            )
        };
    }
    let _ = unsafe { LocalFree(HLOCAL(sd.0)) };
}

pub fn save_identity(identity_path: &Path, identity: &HostIdentity) -> Result<(), IdentityError> {
    if let Some(parent) = identity_path.parent() {
        fs::create_dir_all(parent)?;
    }
    let tmp: PathBuf = identity_path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(identity)?;
    fs::write(&tmp, json)?;
    #[cfg(windows)]
    apply_owner_only_acl(&tmp);
    fs::rename(&tmp, identity_path)?;
    #[cfg(windows)]
    apply_owner_only_acl(identity_path);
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
    if let Some(install_id) = client_installation_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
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
    lan_ips: &[String],
    port: u16,
    fingerprint_sha256: &str,
    invite_code: Option<&str>,
    expires_at_ms: Option<i64>,
) -> serde_json::Value {
    let endpoints: Vec<serde_json::Value> = if lan_ips.is_empty() {
        vec![serde_json::json!({
            "transport": "lan-https",
            "address": "127.0.0.1",
            "port": port,
        })]
    } else {
        lan_ips
            .iter()
            .take(8)
            .map(|ip| {
                serde_json::json!({
                    "transport": "lan-https",
                    "address": ip,
                    "port": port,
                })
            })
            .collect()
    };
    let expires_at = expires_at_ms
        .and_then(DateTime::from_timestamp_millis)
        .unwrap_or_else(Utc::now)
        .to_rfc3339_opts(SecondsFormat::Millis, true);
    let safe_name: String = display_name
        .chars()
        .filter(|c| !c.is_control())
        .take(48)
        .collect();
    serde_json::json!({
        "protocol": "doremi-pair",
        "version": 1,
        "hostId": host_id,
        "hostName": if safe_name.is_empty() { "NOT Desktop Host" } else { &safe_name },
        "endpoints": endpoints,
        "identityAlgorithm": "spki-sha256",
        "identityFingerprint": format_colon_fingerprint(fingerprint_sha256),
        "invitation": invite_code.unwrap_or(""),
        "expiresAt": expires_at,
    })
}

pub fn issue_poll_token() -> (String, String) {
    let raw = random_token(24);
    let salt = random_token(12);
    (raw, salt)
}
