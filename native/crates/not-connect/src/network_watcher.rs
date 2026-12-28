use std::time::{Duration, Instant};

use chrono::Utc;
use tokio::sync::{mpsc, watch};

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum NetworkChangeReason {
    IpAddressChanged,
    InterfaceChanged,
    SleepResume,
    ManualRefresh,
}

pub struct NetworkChangeWatcher {
    #[cfg(windows)]
    handles: Vec<windows_handles::WinNotifyHandle>,
}

#[cfg(windows)]
mod windows_handles {
    use std::ffi::c_void;
    use tokio::sync::mpsc::UnboundedSender;
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::NetworkManagement::IpHelper::{
        CancelMibChangeNotify2, MIB_IPINTERFACE_ROW, MIB_NOTIFICATION_TYPE,
        MIB_UNICASTIPADDRESS_ROW, NotifyIpInterfaceChange, NotifyUnicastIpAddressChange,
    };
    use windows::Win32::Networking::WinSock::AF_INET;

    use super::NetworkChangeReason;

    pub struct WinNotifyHandle {
        handle: HANDLE,
        ctx_ptr: *mut UnboundedSender<NetworkChangeReason>,
    }

    // SAFETY: HANDLE from NotifyUnicastIpAddressChange/NotifyIpInterfaceChange is thread-safe
    // to cancel from Drop on any thread, and UnboundedSender is Send + Sync.
    unsafe impl Send for WinNotifyHandle {}
    unsafe impl Sync for WinNotifyHandle {}

    unsafe extern "system" fn on_unicast_ip_change(
        caller_context: *const c_void,
        _row: *const MIB_UNICASTIPADDRESS_ROW,
        _notification_type: MIB_NOTIFICATION_TYPE,
    ) {
        if !caller_context.is_null() {
            let tx = unsafe { &*(caller_context as *const UnboundedSender<NetworkChangeReason>) };
            let _ = tx.send(NetworkChangeReason::IpAddressChanged);
        }
    }

    unsafe extern "system" fn on_interface_change(
        caller_context: *const c_void,
        _row: *const MIB_IPINTERFACE_ROW,
        _notification_type: MIB_NOTIFICATION_TYPE,
    ) {
        if !caller_context.is_null() {
            let tx = unsafe { &*(caller_context as *const UnboundedSender<NetworkChangeReason>) };
            let _ = tx.send(NetworkChangeReason::InterfaceChanged);
        }
    }

    pub fn register_windows_watchers(
        tx: &UnboundedSender<NetworkChangeReason>,
    ) -> Result<Vec<WinNotifyHandle>, String> {
        let mut out = Vec::new();

        let ip_ctx = Box::into_raw(Box::new(tx.clone()));
        let mut ip_handle = HANDLE::default();
        let ip_err = unsafe {
            NotifyUnicastIpAddressChange(
                AF_INET,
                Some(on_unicast_ip_change),
                Some(ip_ctx as *const c_void),
                false,
                &mut ip_handle,
            )
        };
        if ip_err.0 != 0 {
            unsafe { drop(Box::from_raw(ip_ctx)) };
            return Err(format!("NotifyUnicastIpAddressChange failed: {:?}", ip_err));
        }
        out.push(WinNotifyHandle {
            handle: ip_handle,
            ctx_ptr: ip_ctx,
        });

        let if_ctx = Box::into_raw(Box::new(tx.clone()));
        let mut if_handle = HANDLE::default();
        let if_err = unsafe {
            NotifyIpInterfaceChange(
                AF_INET,
                Some(on_interface_change),
                Some(if_ctx as *const c_void),
                false,
                &mut if_handle,
            )
        };
        if if_err.0 != 0 {
            unsafe { drop(Box::from_raw(if_ctx)) };
            return Err(format!("NotifyIpInterfaceChange failed: {:?}", if_err));
        }
        out.push(WinNotifyHandle {
            handle: if_handle,
            ctx_ptr: if_ctx,
        });

        Ok(out)
    }

    impl Drop for WinNotifyHandle {
        fn drop(&mut self) {
            // CancelMibChangeNotify2 blocks until any in-flight callback finishes,
            // so reclaiming ctx_ptr immediately afterward is memory-safe.
            let _ = unsafe { CancelMibChangeNotify2(self.handle) };
            if !self.ctx_ptr.is_null() {
                unsafe { drop(Box::from_raw(self.ctx_ptr)) };
                self.ctx_ptr = std::ptr::null_mut();
            }
        }
    }
}

impl NetworkChangeWatcher {
    pub fn start(
        tx: mpsc::UnboundedSender<NetworkChangeReason>,
        mut shutdown_rx: watch::Receiver<bool>,
    ) -> Result<Self, String> {
        #[cfg(windows)]
        let handles = windows_handles::register_windows_watchers(&tx)?;

        // Lightweight sleep/resume wall-clock jump detector (30s interval, ~0% CPU).
        tokio::spawn(async move {
            let mut last_mono = Instant::now();
            let mut last_wall = Utc::now().timestamp_millis();
            let mut interval = tokio::time::interval(Duration::from_secs(30));
            interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
            interval.tick().await;
            loop {
                tokio::select! {
                    _ = shutdown_rx.changed() => {
                        if *shutdown_rx.borrow() {
                            break;
                        }
                    }
                    _ = interval.tick() => {
                        let now_mono = Instant::now();
                        let now_wall = Utc::now().timestamp_millis();
                        let mono_ms = now_mono.duration_since(last_mono).as_millis() as i64;
                        let wall_ms = now_wall - last_wall;
                        if (wall_ms - mono_ms).abs() > 15_000 {
                            let _ = tx.send(NetworkChangeReason::SleepResume);
                        }
                        last_mono = now_mono;
                        last_wall = now_wall;
                    }
                }
            }
        });

        Ok(Self {
            #[cfg(windows)]
            handles,
        })
    }
}
