use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr};

use mdns_sd::{ServiceDaemon, ServiceInfo};

pub const MDNS_SERVICE_TYPE: &str = "_doremi._tcp.local.";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EligibleLanInterface {
    pub name: String,
    pub address: String,
    pub is_likely_virtual: bool,
}

fn is_likely_virtual_adapter(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    const PATTERNS: &[&str] = &[
        "vethernet",
        "hyper-v",
        "wsl",
        "vmware",
        "virtualbox",
        "vbox",
        "docker",
        "loopback",
        "teredo",
        "isatap",
        "tailscale",
        "wireguard",
        "tun",
        "tap",
        "radmin",
        "hamachi",
    ];
    PATTERNS.iter().any(|p| lower.contains(p))
}

/// Strictly allows RFC 1918 private LAN IPv4 addresses:
/// 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16.
/// Excludes loopback, link-local APIPA (169.254.x.x), and Tailscale CGNAT (100.64.0.0/10).
pub fn is_rfc1918_lan_ipv4(ip: Ipv4Addr) -> bool {
    let [a, b, _, _] = ip.octets();
    a == 10 || (a == 172 && (16..=31).contains(&b)) || (a == 192 && b == 168)
}

pub fn list_eligible_lan_interfaces() -> Vec<EligibleLanInterface> {
    let mut physical = Vec::new();
    let mut virtual_ifaces = Vec::new();

    if let Ok(ifaces) = local_ip_address::list_afinet_netifas() {
        for (name, ip) in ifaces {
            if let IpAddr::V4(v4) = ip
                && is_rfc1918_lan_ipv4(v4)
            {
                let entry = EligibleLanInterface {
                    is_likely_virtual: is_likely_virtual_adapter(&name),
                    name,
                    address: v4.to_string(),
                };
                if entry.is_likely_virtual {
                    virtual_ifaces.push(entry);
                } else {
                    physical.push(entry);
                }
            }
        }
    }

    physical.sort_by(|a, b| a.address.cmp(&b.address).then(a.name.cmp(&b.name)));
    virtual_ifaces.sort_by(|a, b| a.address.cmp(&b.address).then(a.name.cmp(&b.name)));
    physical.extend(virtual_ifaces);
    physical
}

pub fn select_preferred_lan_ips_from_interfaces(ifaces: &[EligibleLanInterface]) -> Vec<String> {
    let physical: Vec<String> = ifaces
        .iter()
        .filter(|i| !i.is_likely_virtual)
        .map(|i| i.address.clone())
        .collect();
    let chosen = if !physical.is_empty() {
        physical
    } else {
        ifaces.iter().map(|i| i.address.clone()).collect()
    };
    let mut deduped = Vec::new();
    for ip in chosen {
        if !deduped.contains(&ip) {
            deduped.push(ip);
        }
    }
    if deduped.is_empty() {
        deduped.push("127.0.0.1".to_string());
    }
    deduped
}

pub fn list_lan_ipv4_addresses() -> Vec<String> {
    select_preferred_lan_ips_from_interfaces(&list_eligible_lan_interfaces())
}

pub fn build_mdns_txt_properties(
    host_id: &str,
    display_name: &str,
    port: u16,
    fingerprint_sha256: &str,
    primary_ip: &str,
) -> HashMap<String, String> {
    let safe_name: String = display_name
        .chars()
        .filter(|c| !c.is_control())
        .take(48)
        .collect();
    let fp_prefix: String = fingerprint_sha256
        .chars()
        .filter(|c| c.is_ascii_hexdigit())
        .take(16)
        .collect::<String>()
        .to_ascii_uppercase();
    let mut props = HashMap::new();
    props.insert("v".to_string(), "2".to_string());
    props.insert("id".to_string(), host_id.to_string());
    props.insert("hostId".to_string(), host_id.to_string());
    props.insert("name".to_string(), safe_name);
    props.insert("port".to_string(), port.to_string());
    props.insert("mode".to_string(), "lan-direct".to_string());
    props.insert("fp".to_string(), fp_prefix);
    props.insert("addr".to_string(), primary_ip.to_string());
    props
}

pub struct MdnsAdvertiser {
    daemon: ServiceDaemon,
    fullname: String,
    host_id: String,
    display_name: String,
    port: u16,
    fingerprint_sha256: String,
}

impl MdnsAdvertiser {
    pub fn start(
        host_id: &str,
        display_name: &str,
        port: u16,
        fingerprint_sha256: &str,
        lan_ips: &[String],
    ) -> Result<Self, String> {
        let daemon = ServiceDaemon::new().map_err(|e| e.to_string())?;
        let mut advertiser = Self {
            daemon,
            fullname: String::new(),
            host_id: host_id.to_string(),
            display_name: display_name.to_string(),
            port,
            fingerprint_sha256: fingerprint_sha256.to_string(),
        };
        advertiser.register_for_ips(lan_ips)?;
        Ok(advertiser)
    }

    fn register_for_ips(&mut self, lan_ips: &[String]) -> Result<(), String> {
        let effective_ips: Vec<String> = if lan_ips.is_empty() {
            list_lan_ipv4_addresses()
        } else {
            lan_ips.to_vec()
        };
        let primary_ip = effective_ips
            .first()
            .map(String::as_str)
            .unwrap_or("127.0.0.1");
        let ip_refs: Vec<&str> = effective_ips.iter().map(String::as_str).collect();
        let short_id = &self.host_id[..8.min(self.host_id.len())];
        let instance_name = format!(
            "doremi-{short_id}-{}",
            self.display_name
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                .take(16)
                .collect::<String>()
        );
        let host_fqdn = format!("not-{short_id}.local.");
        let props = build_mdns_txt_properties(
            &self.host_id,
            &self.display_name,
            self.port,
            &self.fingerprint_sha256,
            primary_ip,
        );

        let service_info = ServiceInfo::new(
            MDNS_SERVICE_TYPE,
            &instance_name,
            &host_fqdn,
            ip_refs.as_slice(),
            self.port,
            Some(props),
        )
        .map_err(|e| e.to_string())?;

        let fullname = service_info.get_fullname().to_string();
        self.daemon
            .register(service_info)
            .map_err(|e| e.to_string())?;
        self.fullname = fullname;
        Ok(())
    }

    pub fn update_endpoints(&mut self, lan_ips: &[String]) -> Result<(), String> {
        if !self.fullname.is_empty() {
            let _ = self.daemon.unregister(&self.fullname);
        }
        self.register_for_ips(lan_ips)
    }

    pub fn stop(self) {
        if !self.fullname.is_empty() {
            let _ = self.daemon.unregister(&self.fullname);
        }
        let _ = self.daemon.shutdown();
    }
}
