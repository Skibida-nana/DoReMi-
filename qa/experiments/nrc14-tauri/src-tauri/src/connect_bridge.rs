use serde_json::Value;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{
    atomic::{AtomicBool, AtomicU64, Ordering},
    Arc, Condvar, Mutex,
};
use std::time::{Duration, Instant};
use tauri::{http, AppHandle, Emitter};

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SidecarStatus {
    NotStarted,
    Starting,
    Ready,
    Stopped,
    Crashed(String),
}

struct PendingCall {
    tx: std::sync::mpsc::Sender<Result<Value, (String, String)>>,
}

struct BridgeInner {
    status: SidecarStatus,
    child: Option<Child>,
    stdin: Option<ChildStdin>,
    media_bridge_port: Option<u16>,
    capabilities: Vec<String>,
    pending: HashMap<u64, PendingCall>,
}

pub struct ConnectBridge {
    user_data_dir: PathBuf,
    library_db_path: PathBuf,
    artwork_cache_dir: PathBuf,
    media_token: String,
    enable_mdns: bool,
    next_id: AtomicU64,
    shutting_down: AtomicBool,
    inner: Arc<(Mutex<BridgeInner>, Condvar)>,
}

#[cfg(windows)]
fn generate_media_token() -> String {
    #[link(name = "bcrypt")]
    unsafe extern "system" {
        fn BCryptGenRandom(
            h_algorithm: *mut core::ffi::c_void,
            pb_buffer: *mut u8,
            cb_buffer: u32,
            dw_flags: u32,
        ) -> i32;
    }
    let mut buf = [0u8; 32];
    let status = unsafe { BCryptGenRandom(core::ptr::null_mut(), buf.as_mut_ptr(), 32, 0x00000002) };
    if status == 0 {
        return buf.iter().map(|b| format!("{b:02x}")).collect();
    }
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{:032x}{:032x}", nanos, std::process::id() as u128)
}

#[cfg(not(windows))]
fn generate_media_token() -> String {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{:032x}{:032x}", nanos, std::process::id() as u128)
}

fn resolve_sidecar_paths() -> Option<(PathBuf, PathBuf, Option<PathBuf>)> {
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(Path::to_path_buf));

    let mut script_candidates: Vec<PathBuf> = Vec::new();
    let mut node_candidates: Vec<PathBuf> = Vec::new();
    let mut node_modules_candidates: Vec<PathBuf> = Vec::new();

    if let Some(ref dir) = exe_dir {
        script_candidates.push(dir.join("sidecar").join("connect-sidecar.cjs"));
        script_candidates.push(dir.join("resources").join("connect-sidecar.cjs"));
        node_candidates.push(dir.join("sidecar").join("node.exe"));
        node_modules_candidates.push(dir.join("sidecar").join("node_modules"));
    }

    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    script_candidates.push(manifest_dir.join("resources").join("connect-sidecar.cjs"));
    if let Some(repo_root) = manifest_dir
        .parent()
        .and_then(|p| p.parent())
        .and_then(|p| p.parent())
        .and_then(|p| p.parent())
    {
        node_modules_candidates.push(repo_root.join("node_modules"));
    }

    let script = script_candidates.into_iter().find(|p| p.is_file())?;
    let node_bin = node_candidates
        .into_iter()
        .find(|p| p.is_file())
        .unwrap_or_else(|| PathBuf::from("node"));
    let node_modules = node_modules_candidates.into_iter().find(|p| p.is_dir());

    Some((node_bin, script, node_modules))
}

impl ConnectBridge {
    pub fn new(
        user_data_dir: PathBuf,
        library_db_path: PathBuf,
        artwork_cache_dir: PathBuf,
    ) -> Self {
        let enable_mdns = std::env::var("NOT_CONNECT_ENABLE_MDNS")
            .map(|v| v != "0")
            .unwrap_or(true);
        Self {
            user_data_dir,
            library_db_path,
            artwork_cache_dir,
            media_token: generate_media_token(),
            enable_mdns,
            next_id: AtomicU64::new(1),
            shutting_down: AtomicBool::new(false),
            inner: Arc::new((
                Mutex::new(BridgeInner {
                    status: SidecarStatus::NotStarted,
                    child: None,
                    stdin: None,
                    media_bridge_port: None,
                    capabilities: Vec::new(),
                    pending: HashMap::new(),
                }),
                Condvar::new(),
            )),
        }
    }

    pub fn status(&self) -> SidecarStatus {
        self.inner
            .0
            .lock()
            .map(|g| g.status.clone())
            .unwrap_or(SidecarStatus::Crashed("Lock poisoned".into()))
    }

    pub fn ensure_started(&self, app: Option<&AppHandle>) -> Result<(), String> {
        if self.shutting_down.load(Ordering::SeqCst) {
            return Err("CONNECT_SHUTTING_DOWN: Connect backend is shutting down.".into());
        }

        let (lock, cvar) = &*self.inner;
        let mut guard = lock.lock().map_err(|_| "Sidecar lock poisoned".to_string())?;

        match &guard.status {
            SidecarStatus::Ready => return Ok(()),
            SidecarStatus::Starting => {
                let deadline = Instant::now() + Duration::from_secs(12);
                while guard.status == SidecarStatus::Starting {
                    let rem = deadline.saturating_duration_since(Instant::now());
                    if rem.is_zero() {
                        return Err("SIDECAR_TIMEOUT: Connect backend startup timed out.".into());
                    }
                    let (g, _) = cvar
                        .wait_timeout(guard, rem)
                        .map_err(|_| "Sidecar wait failed".to_string())?;
                    guard = g;
                }
                return match &guard.status {
                    SidecarStatus::Ready => Ok(()),
                    SidecarStatus::Crashed(msg) => Err(format!("SIDECAR_CRASHED: {msg}")),
                    _ => Err("SIDECAR_UNAVAILABLE: Connect backend did not become ready.".into()),
                };
            }
            SidecarStatus::NotStarted | SidecarStatus::Stopped | SidecarStatus::Crashed(_) => {
                guard.status = SidecarStatus::Starting;
                guard.media_bridge_port = None;
            }
        }

        let Some((node_bin, script_path, node_modules)) = resolve_sidecar_paths() else {
            guard.status = SidecarStatus::Crashed("connect-sidecar.cjs not found".into());
            cvar.notify_all();
            return Err("SIDECAR_MISSING: Connect sidecar bundle not found.".into());
        };

        let mut cmd = Command::new(&node_bin);
        cmd.arg(&script_path)
            .env("NOT_CONNECT_USER_DATA_DIR", &self.user_data_dir)
            .env("NOT_CONNECT_LIBRARY_DB", &self.library_db_path)
            .env("NOT_CONNECT_ARTWORK_DIR", &self.artwork_cache_dir)
            .env("NOT_CONNECT_MEDIA_TOKEN", &self.media_token)
            .env("NOT_CONNECT_APP_VERSION", env!("CARGO_PKG_VERSION"))
            .env(
                "NOT_CONNECT_ENABLE_MDNS",
                if self.enable_mdns { "1" } else { "0" },
            )
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        if let Some(nm) = node_modules {
            cmd.env("NODE_PATH", nm);
        }

        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(e) => {
                let msg = format!("Failed to spawn Connect sidecar: {e}");
                guard.status = SidecarStatus::Crashed(msg.clone());
                cvar.notify_all();
                return Err(msg);
            }
        };

        let stdin = child.stdin.take();
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();
        guard.child = Some(child);
        guard.stdin = stdin;

        if let Some(stderr_pipe) = stderr {
            std::thread::spawn(move || {
                let reader = BufReader::new(stderr_pipe);
                for line in reader.lines().map_while(Result::ok) {
                    let _ = line;
                }
            });
        }

        let inner_arc = Arc::clone(&self.inner);
        let app_clone = app.cloned();
        if let Some(stdout_pipe) = stdout {
            std::thread::spawn(move || {
                let reader = BufReader::new(stdout_pipe);
                for line in reader.lines().map_while(Result::ok) {
                    let trimmed = line.trim();
                    if trimmed.is_empty() {
                        continue;
                    }
                    let Ok(msg) = serde_json::from_str::<Value>(trimmed) else {
                        continue;
                    };

                    if let Some(event_name) = msg.get("event").and_then(Value::as_str) {
                        let payload = msg.get("payload").cloned().unwrap_or(Value::Null);
                        if event_name == "ready" {
                            if let Ok(mut g) = inner_arc.0.lock() {
                                g.media_bridge_port = payload
                                    .get("mediaBridgePort")
                                    .and_then(Value::as_u64)
                                    .and_then(|p| u16::try_from(p).ok());
                                g.capabilities = payload
                                    .get("capabilities")
                                    .and_then(Value::as_array)
                                    .map(|arr| {
                                        arr.iter()
                                            .filter_map(Value::as_str)
                                            .map(String::from)
                                            .collect()
                                    })
                                    .unwrap_or_default();
                                g.status = SidecarStatus::Ready;
                                inner_arc.1.notify_all();
                            }
                        } else if event_name == "fatal" {
                            let err_msg = payload
                                .get("message")
                                .and_then(Value::as_str)
                                .unwrap_or("Fatal sidecar error")
                                .to_string();
                            if let Ok(mut g) = inner_arc.0.lock() {
                                g.status = SidecarStatus::Crashed(err_msg);
                                inner_arc.1.notify_all();
                            }
                        } else if let Some(ref handle) = app_clone {
                            let _ = handle.emit(event_name, payload);
                        }
                        continue;
                    }

                    if let Some(id) = msg.get("id").and_then(Value::as_u64) {
                        let ok = msg.get("ok").and_then(Value::as_bool).unwrap_or(false);
                        let resp = if ok {
                            Ok(msg.get("result").cloned().unwrap_or(Value::Null))
                        } else {
                            let code = msg
                                .pointer("/error/code")
                                .and_then(Value::as_str)
                                .unwrap_or("CONNECT_RPC_ERROR")
                                .to_string();
                            let message = msg
                                .pointer("/error/message")
                                .and_then(Value::as_str)
                                .unwrap_or("Connect backend error")
                                .to_string();
                            Err((code, message))
                        };
                        if let Ok(mut g) = inner_arc.0.lock() {
                            if let Some(pending) = g.pending.remove(&id) {
                                let _ = pending.tx.send(resp);
                            }
                        }
                    }
                }

                // Stdout closed -> sidecar exited
                if let Ok(mut g) = inner_arc.0.lock() {
                    let exit_code = g
                        .child
                        .as_mut()
                        .and_then(|c| c.try_wait().ok().flatten())
                        .and_then(|s| s.code());
                    if g.status != SidecarStatus::Stopped {
                        g.status = SidecarStatus::Crashed(format!(
                            "Connect sidecar exited unexpectedly (code={:?})",
                            exit_code
                        ));
                    }
                    g.stdin = None;
                    g.media_bridge_port = None;
                    let pending = std::mem::take(&mut g.pending);
                    for (_, p) in pending {
                        let _ = p.tx.send(Err((
                            "SIDECAR_EXITED".into(),
                            "Connect sidecar process exited.".into(),
                        )));
                    }
                    inner_arc.1.notify_all();
                }
            });
        }

        let deadline = Instant::now() + Duration::from_secs(12);
        while guard.status == SidecarStatus::Starting {
            let rem = deadline.saturating_duration_since(Instant::now());
            if rem.is_zero() {
                return Err("SIDECAR_TIMEOUT: Connect sidecar readiness handshake timed out.".into());
            }
            let (g, _) = cvar
                .wait_timeout(guard, rem)
                .map_err(|_| "Sidecar wait failed".to_string())?;
            guard = g;
        }

        match &guard.status {
            SidecarStatus::Ready => Ok(()),
            SidecarStatus::Crashed(msg) => Err(format!("SIDECAR_CRASHED: {msg}")),
            _ => Err("SIDECAR_UNAVAILABLE: Connect sidecar not ready.".into()),
        }
    }

    pub fn invoke(
        &self,
        app: Option<&AppHandle>,
        method: &str,
        params: Vec<Value>,
        timeout: Duration,
    ) -> Result<Value, String> {
        self.ensure_started(app)?;

        let id = self.next_id.fetch_add(1, Ordering::SeqCst);
        let (tx, rx) = std::sync::mpsc::channel();
        let line = serde_json::json!({
            "id": id,
            "method": method,
            "params": params,
        })
        .to_string();

        {
            let mut guard = self
                .inner
                .0
                .lock()
                .map_err(|_| "Sidecar lock poisoned".to_string())?;
            if guard.status != SidecarStatus::Ready {
                return Err("SIDECAR_UNAVAILABLE: Connect sidecar is not ready.".into());
            }
            guard.pending.insert(id, PendingCall { tx });
            let Some(ref mut stdin) = guard.stdin else {
                guard.pending.remove(&id);
                return Err("SIDECAR_UNAVAILABLE: Connect sidecar stdin closed.".into());
            };
            if let Err(e) = writeln!(stdin, "{line}").and_then(|_| stdin.flush()) {
                guard.pending.remove(&id);
                return Err(format!("SIDECAR_WRITE_ERROR: {e}"));
            }
        }

        match rx.recv_timeout(timeout) {
            Ok(Ok(val)) => Ok(val),
            Ok(Err((code, msg))) => Err(format!("{code}: {msg}")),
            Err(_) => {
                if let Ok(mut g) = self.inner.0.lock() {
                    g.pending.remove(&id);
                }
                Err(format!("SIDECAR_TIMEOUT: {method} timed out"))
            }
        }
    }

    pub fn proxy_remote_media(
        &self,
        app: Option<&AppHandle>,
        kind: &str,
        rest_path: &str,
        method: &str,
        range_header: Option<&str>,
    ) -> http::Response<Vec<u8>> {
        let empty_err = |status: u16| {
            http::Response::builder()
                .status(status)
                .header("Access-Control-Allow-Origin", "*")
                .body(Vec::new())
                .unwrap()
        };

        if self.ensure_started(app).is_err() {
            return empty_err(503);
        }

        let port = match self.inner.0.lock() {
            Ok(g) => g.media_bridge_port,
            Err(_) => None,
        };
        let Some(port) = port else {
            return empty_err(503);
        };

        let Ok(mut stream) = TcpStream::connect(("127.0.0.1", port)) else {
            return empty_err(502);
        };
        let _ = stream.set_read_timeout(Some(Duration::from_secs(20)));
        let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));

        let target_path = format!("/{kind}/{rest_path}");
        let mut req_str = format!(
            "{method} {target_path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nx-not-media-token: {}\r\nConnection: close\r\n",
            self.media_token
        );
        if let Some(r) = range_header {
            let clean_r = r.replace(['\r', '\n'], "");
            req_str.push_str(&format!("Range: {clean_r}\r\n"));
        }
        req_str.push_str("\r\n");

        if stream.write_all(req_str.as_bytes()).is_err() {
            return empty_err(502);
        }

        let mut raw = Vec::new();
        if stream.read_to_end(&mut raw).is_err() {
            return empty_err(502);
        }

        let Some(header_end) = raw.windows(4).position(|w| w == b"\r\n\r\n") else {
            return empty_err(502);
        };
        let header_str = String::from_utf8_lossy(&raw[..header_end]);
        let body = raw[header_end + 4..].to_vec();

        let mut lines = header_str.split("\r\n");
        let status_line = lines.next().unwrap_or("HTTP/1.1 502 Bad Gateway");
        let status_code = status_line
            .split_whitespace()
            .nth(1)
            .and_then(|s| s.parse::<u16>().ok())
            .unwrap_or(502);

        let mut builder = http::Response::builder()
            .status(status_code)
            .header("Access-Control-Allow-Origin", "*");
        for hdr in lines {
            if let Some((k, v)) = hdr.split_once(':') {
                let key = k.trim();
                let lower = key.to_ascii_lowercase();
                if lower == "transfer-encoding"
                    || lower == "connection"
                    || lower == "access-control-allow-origin"
                {
                    continue;
                }
                builder = builder.header(key, v.trim());
            }
        }

        builder.body(body).unwrap_or_else(|_| empty_err(500))
    }

    pub fn shutdown(&self) {
        self.shutting_down.store(true, Ordering::SeqCst);
        let id = self.next_id.fetch_add(1, Ordering::SeqCst);
        let shutdown_line = serde_json::json!({
            "id": id,
            "method": "shutdown",
            "params": [],
        })
        .to_string();

        let mut child_opt: Option<Child> = None;
        if let Ok(mut g) = self.inner.0.lock() {
            g.status = SidecarStatus::Stopped;
            if let Some(ref mut stdin) = g.stdin {
                let _ = writeln!(stdin, "{shutdown_line}");
                let _ = stdin.flush();
            }
            g.stdin = None;
            child_opt = g.child.take();
        }

        if let Some(mut child) = child_opt {
            let deadline = Instant::now() + Duration::from_millis(2500);
            loop {
                match child.try_wait() {
                    Ok(Some(_)) => break,
                    Ok(None) => {
                        if Instant::now() >= deadline {
                            let _ = child.kill();
                            let _ = child.wait();
                            break;
                        }
                        std::thread::sleep(Duration::from_millis(40));
                    }
                    Err(_) => break,
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn connect_bridge_handshake_and_clean_shutdown() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let bridge = ConnectBridge::new(
            tmp.path().to_path_buf(),
            tmp.path().join("missing-lib.db"),
            tmp.path().join("artwork"),
        );

        let snap = bridge
            .invoke(None, "connect.getHostSnapshot", vec![], Duration::from_secs(10))
            .expect("host snapshot");
        assert_eq!(snap.get("state").and_then(Value::as_str), Some("STOPPED"));
        assert_eq!(bridge.status(), SidecarStatus::Ready);

        // Unauthorized / unknown method rejected cleanly
        let err = bridge
            .invoke(None, "connect.nonExistent", vec![], Duration::from_secs(5))
            .expect_err("unknown method should fail");
        assert!(err.contains("UNKNOWN_METHOD"));

        bridge.shutdown();
        assert_eq!(bridge.status(), SidecarStatus::Stopped);
    }
}
