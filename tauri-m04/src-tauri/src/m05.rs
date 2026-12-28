use std::{
    path::PathBuf,
    sync::Arc,
};

use not_connect::{
    CatalogProvider, ConnectHostServer, HostStatusDto, InMemoryCatalogProvider,
    NetworkRefreshOutcome, PairingMode, RequestAuditEntry, StorageCatalogProvider,
    discovery::list_lan_ipv4_addresses,
};
use not_storage::{
    connection::StorageDb,
    repositories::get_library_summary,
};
use serde::{Deserialize, Serialize};
use tauri::{Emitter, State};

use crate::commands::AppRuntimeState;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectHostConfigSnapshot {
    pub running: bool,
    pub status: Option<HostStatusDto>,
    pub identity_path: String,
    pub last_error: Option<String>,
}

pub struct ConnectHostManager {
    inner: tokio::sync::Mutex<Option<ConnectHostServer>>,
    last_error: std::sync::Mutex<Option<String>>,
    app_handle: std::sync::Mutex<Option<tauri::AppHandle>>,
    identity_path: PathBuf,
    display_name: String,
    default_port: u16,
    storage: Arc<StorageDb>,
    fixtures_dir: PathBuf,
}

impl ConnectHostManager {
    pub fn new(
        identity_path: PathBuf,
        display_name: String,
        default_port: u16,
        storage: Arc<StorageDb>,
        fixtures_dir: PathBuf,
    ) -> Self {
        Self {
            inner: tokio::sync::Mutex::new(None),
            last_error: std::sync::Mutex::new(None),
            app_handle: std::sync::Mutex::new(None),
            identity_path,
            display_name,
            default_port,
            storage,
            fixtures_dir,
        }
    }

    pub fn attach_app_handle(&self, handle: tauri::AppHandle) {
        *self.app_handle.lock().unwrap() = Some(handle);
    }

    fn emit_status_if_attached(&self, status: &HostStatusDto) {
        if let Some(handle) = self.app_handle.lock().unwrap().as_ref() {
            let _ = handle.emit("connect:host-status-changed", status);
        }
    }

    fn build_catalog(&self, prefer_fixtures_if_empty: bool) -> Arc<dyn CatalogProvider> {
        let count = get_library_summary(&self.storage)
            .map(|s| s.available_tracks)
            .unwrap_or(0);
        if count == 0 && prefer_fixtures_if_empty && self.fixtures_dir.exists() {
            Arc::new(InMemoryCatalogProvider::from_audio_dir(&self.fixtures_dir))
        } else {
            Arc::new(StorageCatalogProvider::new(self.storage.clone()))
        }
    }

    pub async fn status_snapshot(&self) -> ConnectHostConfigSnapshot {
        let guard = self.inner.lock().await;
        let status = guard.as_ref().map(|s| s.status());
        let last_error = self.last_error.lock().unwrap().clone();
        ConnectHostConfigSnapshot {
            running: status.is_some(),
            status,
            identity_path: self.identity_path.to_string_lossy().into_owned(),
            last_error,
        }
    }

    pub async fn start_host(
        &self,
        port: Option<u16>,
        display_name: Option<String>,
        enable_mdns: Option<bool>,
        prefer_fixtures_if_empty: bool,
    ) -> Result<HostStatusDto, String> {
        let mut guard = self.inner.lock().await;
        if let Some(existing) = guard.as_ref() {
            return Ok(existing.status());
        }
        let bind_port = port.unwrap_or(self.default_port);
        let name = display_name
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| self.display_name.clone());
        let catalog = self.build_catalog(prefer_fixtures_if_empty);
        match ConnectHostServer::start(
            self.identity_path.clone(),
            name,
            bind_port,
            enable_mdns.unwrap_or(true),
            catalog,
        )
        .await
        {
            Ok(server) => {
                *self.last_error.lock().unwrap() = None;
                let handle_opt = self.app_handle.lock().unwrap().clone();
                if let Some(handle) = handle_opt {
                    server.set_on_status_changed(Arc::new(move |dto| {
                        let _ = handle.emit("connect:host-status-changed", &dto);
                    }));
                }
                let st = server.status();
                self.emit_status_if_attached(&st);
                *guard = Some(server);
                Ok(st)
            }
            Err(err) => {
                *self.last_error.lock().unwrap() = Some(err.clone());
                Err(err)
            }
        }
    }

    pub async fn stop_host(&self) -> ConnectHostConfigSnapshot {
        let mut guard = self.inner.lock().await;
        if let Some(server) = guard.take() {
            server.stop().await;
        }
        ConnectHostConfigSnapshot {
            running: false,
            status: None,
            identity_path: self.identity_path.to_string_lossy().into_owned(),
            last_error: self.last_error.lock().unwrap().clone(),
        }
    }

    pub async fn regenerate_invite(&self, ttl_ms: Option<i64>) -> Result<HostStatusDto, String> {
        let guard = self.inner.lock().await;
        let server = guard
            .as_ref()
            .ok_or_else(|| "HOST_NOT_RUNNING".to_string())?;
        Ok(server.regenerate_invite(ttl_ms.unwrap_or(15 * 60 * 1000)))
    }

    pub async fn set_pairing_mode(&self, mode: PairingMode) -> Result<HostStatusDto, String> {
        let guard = self.inner.lock().await;
        let server = guard
            .as_ref()
            .ok_or_else(|| "HOST_NOT_RUNNING".to_string())?;
        Ok(server.set_pairing_mode(mode))
    }

    pub async fn approve_enrollment(&self, request_id: &str) -> Result<HostStatusDto, String> {
        let guard = self.inner.lock().await;
        let server = guard
            .as_ref()
            .ok_or_else(|| "HOST_NOT_RUNNING".to_string())?;
        server.approve_pending_enrollment(request_id)
    }

    pub async fn reject_enrollment(&self, request_id: &str) -> Result<HostStatusDto, String> {
        let guard = self.inner.lock().await;
        let server = guard
            .as_ref()
            .ok_or_else(|| "HOST_NOT_RUNNING".to_string())?;
        server.reject_pending_enrollment(request_id)
    }

    pub async fn revoke_device(&self, device_id: &str) -> Result<HostStatusDto, String> {
        let guard = self.inner.lock().await;
        let server = guard
            .as_ref()
            .ok_or_else(|| "HOST_NOT_RUNNING".to_string())?;
        server.revoke_device(device_id)
    }

    pub async fn get_audit(&self) -> Vec<RequestAuditEntry> {
        let guard = self.inner.lock().await;
        let Some(server) = guard.as_ref() else {
            return Vec::new();
        };
        server.state.read().unwrap().audit.clone()
    }

    pub async fn refresh_network(
        &self,
        override_ips: Option<Vec<String>>,
    ) -> Result<NetworkRefreshOutcome, String> {
        let guard = self.inner.lock().await;
        let server = guard
            .as_ref()
            .ok_or_else(|| "HOST_NOT_RUNNING".to_string())?;
        let ips = override_ips.unwrap_or_else(list_lan_ipv4_addresses);
        let outcome = server.refresh_network_endpoints(ips)?;
        let st = server.status();
        self.emit_status_if_attached(&st);
        Ok(outcome)
    }

    pub async fn revoke_invitation(&self) -> Result<HostStatusDto, String> {
        let guard = self.inner.lock().await;
        let server = guard
            .as_ref()
            .ok_or_else(|| "HOST_NOT_RUNNING".to_string())?;
        let st = server.revoke_invitation();
        self.emit_status_if_attached(&st);
        Ok(st)
    }

    pub async fn disconnect_device(&self, device_id: &str) -> Result<HostStatusDto, String> {
        let guard = self.inner.lock().await;
        let server = guard
            .as_ref()
            .ok_or_else(|| "HOST_NOT_RUNNING".to_string())?;
        let st = server.disconnect_device_streams(device_id);
        self.emit_status_if_attached(&st);
        Ok(st)
    }
}

#[tauri::command]
pub async fn connect_host_get_status(
    state: State<'_, AppRuntimeState>,
) -> Result<ConnectHostConfigSnapshot, String> {
    Ok(state.connect_host.status_snapshot().await)
}

#[tauri::command]
pub async fn connect_host_start(
    state: State<'_, AppRuntimeState>,
    port: Option<u16>,
    display_name: Option<String>,
    enable_mdns: Option<bool>,
) -> Result<HostStatusDto, String> {
    state
        .connect_host
        .start_host(port, display_name, enable_mdns, true)
        .await
}

#[tauri::command]
pub async fn connect_host_stop(
    state: State<'_, AppRuntimeState>,
) -> Result<ConnectHostConfigSnapshot, String> {
    Ok(state.connect_host.stop_host().await)
}

#[tauri::command]
pub async fn connect_host_regenerate_invite(
    state: State<'_, AppRuntimeState>,
    ttl_ms: Option<i64>,
) -> Result<HostStatusDto, String> {
    state.connect_host.regenerate_invite(ttl_ms).await
}

#[tauri::command]
pub async fn connect_host_set_pairing_mode(
    state: State<'_, AppRuntimeState>,
    mode: PairingMode,
) -> Result<HostStatusDto, String> {
    state.connect_host.set_pairing_mode(mode).await
}

#[tauri::command]
pub async fn connect_host_approve_enrollment(
    state: State<'_, AppRuntimeState>,
    request_id: String,
) -> Result<HostStatusDto, String> {
    state.connect_host.approve_enrollment(&request_id).await
}

#[tauri::command]
pub async fn connect_host_reject_enrollment(
    state: State<'_, AppRuntimeState>,
    request_id: String,
) -> Result<HostStatusDto, String> {
    state.connect_host.reject_enrollment(&request_id).await
}

#[tauri::command]
pub async fn connect_host_revoke_device(
    state: State<'_, AppRuntimeState>,
    device_id: String,
) -> Result<HostStatusDto, String> {
    state.connect_host.revoke_device(&device_id).await
}

#[tauri::command]
pub async fn connect_host_get_audit(
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<RequestAuditEntry>, String> {
    Ok(state.connect_host.get_audit().await)
}

#[tauri::command]
pub async fn connect_host_refresh_network(
    state: State<'_, AppRuntimeState>,
    override_ips: Option<Vec<String>>,
) -> Result<NetworkRefreshOutcome, String> {
    state.connect_host.refresh_network(override_ips).await
}

#[tauri::command]
pub async fn connect_host_revoke_invitation(
    state: State<'_, AppRuntimeState>,
) -> Result<HostStatusDto, String> {
    state.connect_host.revoke_invitation().await
}

#[tauri::command]
pub async fn connect_host_disconnect_device(
    state: State<'_, AppRuntimeState>,
    device_id: String,
) -> Result<HostStatusDto, String> {
    state.connect_host.disconnect_device(&device_id).await
}
