use std::collections::HashMap;
use std::net::IpAddr;

use mdns_sd::{ServiceDaemon, ServiceInfo};

use crate::auth::is_private_or_loopback;

pub const MDNS_SERVICE_TYPE: &str = "_doremi._tcp.local.";

pub fn list_lan_ipv4_addresses() -> Vec<String> {
    let mut ips: Vec<String> = Vec::new();
    if let Ok(ifaces) = local_ip_address::list_afinet_netifas() {
        for (_name, ip) in ifaces {
            if let IpAddr::V4(v4) = ip {
                if !v4.is_loopback() && !v4.is_link_local() && is_private_or_loopback(IpAddr::V4(v4)) {
                    let s = v4.to_string();
                    if !ips.contains(&s) {
                        ips.push(s);
                    }
                }
            }
        }
    }
    if ips.is_empty() {
        ips.push("127.0.0.1".to_string());
    }
    ips
}

pub struct MdnsAdvertiser {
    daemon: ServiceDaemon,
    fullname: String,
}

impl MdnsAdvertiser {
    pub fn start(
        host_id: &str,
        display_name: &str,
        port: u16,
        fingerprint_sha256: &str,
    ) -> Result<Self, String> {
        let daemon = ServiceDaemon::new().map_err(|e| e.to_string())?;
        let ips = list_lan_ipv4_addresses();
        let ip_refs: Vec<&str> = ips.iter().map(String::as_str).collect();
        let instance_name = format!(
            "{}-{}",
            display_name.chars().take(24).collect::<String>(),
            &host_id[..8.min(host_id.len())]
        );
        let host_fqdn = format!("not-{}.local.", &host_id[..8.min(host_id.len())]);

        let mut props = HashMap::new();
        props.insert("hostId".to_string(), host_id.to_string());
        props.insert("fp".to_string(), fingerprint_sha256[..16.min(fingerprint_sha256.len())].to_string());
        props.insert("v".to_string(), "1".to_string());

        let service_info = ServiceInfo::new(
            MDNS_SERVICE_TYPE,
            &instance_name,
            &host_fqdn,
            ip_refs.as_slice(),
            port,
            Some(props),
        )
        .map_err(|e| e.to_string())?;

        let fullname = service_info.get_fullname().to_string();
        daemon.register(service_info).map_err(|e| e.to_string())?;
        Ok(Self { daemon, fullname })
    }

    pub fn stop(self) {
        let _ = self.daemon.unregister(&self.fullname);
        let _ = self.daemon.shutdown();
    }
}
