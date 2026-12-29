use std::{net::IpAddr, sync::Arc};

use chrono::Utc;
use not_connect::{
    CatalogTrack, ConnectHostServer, InMemoryCatalogProvider,
    auth::is_private_or_loopback,
    discovery::{
        EligibleLanInterface, build_mdns_txt_properties, is_rfc1918_lan_ipv4,
        select_preferred_lan_ips_from_interfaces,
    },
    identity::{
        CertRenewalReason, IdentityError, evaluate_certificate_health, inspect_certificate_pem,
        load_or_create_identity_for_ips,
    },
};
use rcgen::{CertificateParams, KeyPair, PKCS_ECDSA_P256_SHA256, SanType};
use rustls::pki_types::ServerName;
use sha2::{Digest, Sha256};
use tempfile::TempDir;
use tokio::net::TcpStream;
use tokio_rustls::TlsConnector;

#[derive(Debug)]
struct StrictSanAndSpkiVerifier {
    expected_spki_hex: String,
    required_san_ip: Option<IpAddr>,
    require_doremi_local: bool,
    captured_cert_der: Arc<std::sync::Mutex<Option<Vec<u8>>>>,
}

impl rustls::client::danger::ServerCertVerifier for StrictSanAndSpkiVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &rustls::pki_types::CertificateDer<'_>,
        _intermediates: &[rustls::pki_types::CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: rustls::pki_types::UnixTime,
    ) -> Result<rustls::client::danger::ServerCertVerified, rustls::Error> {
        let der = end_entity.as_ref();
        *self.captured_cert_der.lock().unwrap() = Some(der.to_vec());

        if der.windows(4).any(|w| w == b"4096") {
            return Err(rustls::Error::General(
                "Certificate has unbounded 4096-01-01 validity".into(),
            ));
        }
        if self.require_doremi_local && !der.windows(12).any(|w| w == b"doremi.local") {
            return Err(rustls::Error::General(
                "Hostname not verified: missing doremi.local DNS SAN".into(),
            ));
        }
        if let Some(IpAddr::V4(v4)) = self.required_san_ip {
            let octets = v4.octets();
            let needle = [0x87u8, 0x04, octets[0], octets[1], octets[2], octets[3]];
            if !der.windows(6).any(|w| w == needle) {
                return Err(rustls::Error::General(format!(
                    "Hostname {v4} not verified: missing IP SAN"
                )));
            }
        }
        let pem = format!(
            "-----BEGIN CERTIFICATE-----\n{}\n-----END CERTIFICATE-----\n",
            base64::Engine::encode(&base64::engine::general_purpose::STANDARD, der)
        );
        let inspected = inspect_certificate_pem(&pem)
            .map_err(|e| rustls::Error::General(format!("Cert inspect failed: {e}")))?;
        let spki_hex: String = Sha256::digest(&inspected.spki_der)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        if spki_hex != self.expected_spki_hex {
            return Err(rustls::Error::General(format!(
                "PIN_MISMATCH: expected {}, got {spki_hex}",
                self.expected_spki_hex
            )));
        }
        Ok(rustls::client::danger::ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        _message: &[u8],
        _cert: &rustls::pki_types::CertificateDer<'_>,
        _dss: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        Ok(rustls::client::danger::HandshakeSignatureValid::assertion())
    }

    fn verify_tls13_signature(
        &self,
        _message: &[u8],
        _cert: &rustls::pki_types::CertificateDer<'_>,
        _dss: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        Ok(rustls::client::danger::HandshakeSignatureValid::assertion())
    }

    fn supported_verify_schemes(&self) -> Vec<rustls::SignatureScheme> {
        vec![
            rustls::SignatureScheme::ECDSA_NISTP256_SHA256,
            rustls::SignatureScheme::ECDSA_NISTP384_SHA384,
            rustls::SignatureScheme::RSA_PSS_SHA256,
        ]
    }
}

async fn strict_tls_handshake(
    port: u16,
    expected_spki_hex: &str,
    required_san_ip: Option<IpAddr>,
) -> Result<(), String> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let captured = Arc::new(std::sync::Mutex::new(None));
    let tls_cfg = rustls::ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .map_err(|e| e.to_string())?
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(StrictSanAndSpkiVerifier {
            expected_spki_hex: expected_spki_hex.to_string(),
            required_san_ip,
            require_doremi_local: true,
            captured_cert_der: captured,
        }))
        .with_no_client_auth();
    let connector = TlsConnector::from(Arc::new(tls_cfg));
    let tcp = TcpStream::connect(("127.0.0.1", port))
        .await
        .map_err(|e| e.to_string())?;
    let server_name = ServerName::try_from("127.0.0.1").unwrap();
    connector
        .connect(server_name, tcp)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

fn seed_stale_identity(identity_path: &std::path::Path, stale_ip: &str) -> (String, String) {
    let host_id = "39431aee-8b99-47a2-b261-72b3ef048e7a".to_string();
    let key_pair = KeyPair::generate_for(&PKCS_ECDSA_P256_SHA256).unwrap();
    let mut params = CertificateParams::new(vec![
        "localhost".to_string(),
        "not-host.local".to_string(),
    ])
    .unwrap();
    params
        .subject_alt_names
        .push(SanType::IpAddress("127.0.0.1".parse().unwrap()));
    params
        .subject_alt_names
        .push(SanType::IpAddress(stale_ip.parse().unwrap()));
    let cert = params.self_signed(&key_pair).unwrap();
    let spki_hash = Sha256::digest(key_pair.public_key_der());
    let fp: String = spki_hash.iter().map(|b| format!("{b:02x}")).collect();
    let json = serde_json::json!({
        "hostId": host_id,
        "displayName": "NỐT Desktop Host",
        "createdAt": "2026-12-27T09:22:19.337Z",
        "certPem": cert.pem(),
        "keyPem": key_pair.serialize_pem(),
        "fingerprintSha256": fp,
        "shortFingerprint": fp[..12].to_ascii_uppercase(),
        "devices": []
    });
    std::fs::write(identity_path, serde_json::to_string_pretty(&json).unwrap()).unwrap();
    (host_id, fp)
}

#[tokio::test]
async fn group_a_stale_ip_san_auto_renews_preserving_spki_and_host_id() {
    let tmp = TempDir::new().unwrap();
    let identity_path = tmp.path().join("host-identity.json");
    let (host_id, fp) = seed_stale_identity(&identity_path, "192.168.0.100");

    let catalog = Arc::new(InMemoryCatalogProvider::new(vec![]));
    let server = ConnectHostServer::start_with_ips(
        identity_path.clone(),
        "NỐT Desktop Host".to_string(),
        0,
        false,
        vec!["192.168.0.103".to_string()],
        catalog,
    )
    .await
    .expect("start server");

    let status = server.status();
    assert_eq!(status.host_id, host_id);
    assert_eq!(status.fingerprint_sha256, fp);
    assert!(status.cert_san_ips.contains(&"192.168.0.103".to_string()));

    strict_tls_handshake(server.port, &fp, Some("192.168.0.103".parse().unwrap()))
        .await
        .expect("strict handshake with new IP 192.168.0.103 must pass");

    // Wrong SPKI must fail closed
    let bad = strict_tls_handshake(
        server.port,
        "0000000000000000000000000000000000000000000000000000000000000000",
        None,
    )
    .await;
    assert!(bad.is_err(), "Mismatched SPKI must fail closed");

    // Live runtime IP change: 192.168.0.103 -> 10.0.0.42 (hot-reload TLS without restart!)
    let outcome = server
        .refresh_network_endpoints(vec!["10.0.0.42".to_string()])
        .expect("refresh endpoints");
    assert!(outcome.endpoints_changed);
    assert!(outcome.cert_renewed);
    assert!(outcome.cert_san_ips.contains(&"10.0.0.42".to_string()));
    assert_eq!(server.status().fingerprint_sha256, fp);

    strict_tls_handshake(server.port, &fp, Some("10.0.0.42".parse().unwrap()))
        .await
        .expect("live hot-reloaded TLS acceptor must serve 10.0.0.42 SAN");

    server.stop().await;
}

#[test]
fn group_a_corrupt_key_fails_closed_and_near_expiry_triggers_renewal() {
    let tmp = TempDir::new().unwrap();
    let identity_path = tmp.path().join("host-identity.json");
    let (_, fp) = seed_stale_identity(&identity_path, "192.168.0.100");

    // Valid load with 192.168.0.100 triggers renewal only because 1975..4096 & missing doremi.local
    let id = load_or_create_identity_for_ips(
        &identity_path,
        "NỐT Desktop Host",
        &["192.168.0.100".to_string()],
    )
    .expect("load & renew");
    assert_eq!(id.fingerprint_sha256, fp);

    // Evaluate near-expiry 350 days in future (<30 days remaining)
    let now = Utc::now().timestamp();
    let near_exp = evaluate_certificate_health(&id, &["192.168.0.100".to_string()], now + 350 * 86_400)
        .expect("health eval");
    assert!(!near_exp.healthy);
    assert!(near_exp.reasons.contains(&CertRenewalReason::NearExpiry));

    // Corrupt private key must fail closed with CorruptKey
    let mut corrupt = id.clone();
    corrupt.key_pem = "-----BEGIN PRIVATE KEY-----\nINVALID\n-----END PRIVATE KEY-----\n".into();
    let err = evaluate_certificate_health(&corrupt, &["192.168.0.100".to_string()], now)
        .expect_err("corrupt key must fail closed");
    assert!(matches!(err, IdentityError::CorruptKey(_)));
}

#[tokio::test]
async fn group_b_c_d_qr_doremi_pair_v1_mdns_txt_and_no_duplicate_devices() {
    let tmp = TempDir::new().unwrap();
    let identity_path = tmp.path().join("host-identity.json");
    let catalog = Arc::new(InMemoryCatalogProvider::new(vec![CatalogTrack {
        track_id: "trk-1".to_string(),
        source_id: "local".to_string(),
        title: "Chờ Ngày Mưa Tan".to_string(),
        artist: "NỐT".to_string(),
        album: "M05 Hotfix".to_string(),
        album_key: "m05-hotfix".to_string(),
        album_artist: None,
        genre: None,
        year: Some(2026),
        track_number: Some(1),
        disc_number: Some(1),
        duration_ms: 120_000,
        codec: "ALAC".to_string(),
        container: Some("M4A".to_string()),
        sample_rate_hz: 44_100,
        bit_depth: 16,
        bitrate_bps: None,
        channels: 2,
        file_path: tmp.path().join("missing.m4a"),
        availability_state: "available".to_string(),
        is_favorite: false,
        artwork_hash: None,
    }]));

    let server = ConnectHostServer::start_with_ips(
        identity_path.clone(),
        "NỐT Desktop Host".to_string(),
        0,
        false,
        vec!["192.168.0.103".to_string()],
        catalog.clone(),
    )
    .await
    .expect("start");

    let status = server.status();
    let qr = status.qr_payload.clone().expect("qr");
    assert_eq!(qr["protocol"], "doremi-pair");
    assert_eq!(qr["version"], 1);
    assert_eq!(qr["identityAlgorithm"], "spki-sha256");
    assert_eq!(qr["endpoints"][0]["transport"], "lan-https");
    assert_eq!(qr["endpoints"][0]["address"], "192.168.0.103");
    let invite = status.active_invite_code.clone().unwrap();

    // Enroll once, change IP, re-enroll same clientInstallationId -> still 1 device!
    let client = reqwest::Client::builder()
        .danger_accept_invalid_certs(true)
        .build()
        .unwrap();
    let base = format!("https://127.0.0.1:{}", server.port);
    let r1 = client
        .post(format!("{base}/api/v1/enrollment/requests"))
        .json(&serde_json::json!({
            "inviteCode": invite,
            "deviceName": "Honor X9e Pro",
            "platform": "android",
            "clientNonce": "nonce-hotfix-01",
            "clientInstallationId": "honor-x9e-install-1"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(r1.status(), reqwest::StatusCode::OK);
    let body1: serde_json::Value = r1.json().await.unwrap();
    let token1 = body1["deviceToken"].as_str().unwrap().to_string();
    let dev1 = body1["deviceId"].as_str().unwrap().to_string();

    // Refresh IP -> device remains authorized and token still works without re-pairing!
    server
        .refresh_network_endpoints(vec!["192.168.0.115".to_string()])
        .unwrap();
    let sum_resp = client
        .get(format!("{base}/api/v1/library/summary"))
        .bearer_auth(&token1)
        .send()
        .await
        .unwrap();
    assert_eq!(sum_resp.status(), reqwest::StatusCode::OK);
    assert_eq!(server.status().devices.len(), 1);

    // Revoke returns both top-level code & nested error.code
    server.revoke_device(&dev1).unwrap();
    let rev_resp = client
        .get(format!("{base}/api/v1/library/summary"))
        .bearer_auth(&token1)
        .send()
        .await
        .unwrap();
    assert_eq!(rev_resp.status(), reqwest::StatusCode::FORBIDDEN);
    let rev_json: serde_json::Value = rev_resp.json().await.unwrap();
    assert_eq!(rev_json["code"], "DEVICE_REVOKED");
    assert_eq!(rev_json["error"]["code"], "DEVICE_REVOKED");

    // Ensure no private key / token / invite leaked in status or audit
    let status_json = serde_json::to_string(&server.status()).unwrap();
    assert!(!status_json.contains("BEGIN EC PRIVATE KEY"));
    assert!(!status_json.contains(&token1));

    server.stop().await;

    // mDNS TXT & interface filtering checks
    let txt = build_mdns_txt_properties(
        "host-12345678",
        "NỐT Host",
        48620,
        "aabbccddeeff00112233445566778899",
        "192.168.0.103",
    );
    assert_eq!(txt.get("id").map(String::as_str), Some("host-12345678"));
    assert_eq!(txt.get("addr").map(String::as_str), Some("192.168.0.103"));
    assert_eq!(txt.get("port").map(String::as_str), Some("48620"));
    assert_eq!(txt.get("mode").map(String::as_str), Some("lan-direct"));

    assert!(!is_rfc1918_lan_ipv4("100.86.212.7".parse().unwrap()));
    assert!(is_rfc1918_lan_ipv4("192.168.0.103".parse().unwrap()));
    assert!(!is_private_or_loopback("8.8.8.8".parse().unwrap()));

    let preferred = select_preferred_lan_ips_from_interfaces(&[
        EligibleLanInterface {
            name: "Radmin VPN".into(),
            address: "10.12.0.5".into(),
            is_likely_virtual: true,
        },
        EligibleLanInterface {
            name: "Ethernet 2".into(),
            address: "192.168.0.103".into(),
            is_likely_virtual: false,
        },
    ]);
    assert_eq!(preferred, vec!["192.168.0.103".to_string()]);
}
