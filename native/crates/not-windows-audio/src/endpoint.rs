use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};

use serde::{Deserialize, Serialize};
use windows::Win32::{
    Devices::FunctionDiscovery::PKEY_Device_FriendlyName,
    Media::Audio::{
        DEVICE_STATE, DEVICE_STATE_ACTIVE, EDataFlow, ERole, IAudioClient, IMMDevice,
        IMMDeviceEnumerator, IMMNotificationClient, IMMNotificationClient_Impl, MMDeviceEnumerator,
        WAVEFORMATEX, eMultimedia, eRender,
    },
    System::Com::{
        CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx, CoTaskMemFree,
        CoUninitialize, STGM_READ, StructuredStorage::PropVariantToStringAlloc,
    },
    UI::Shell::PropertiesSystem::PROPERTYKEY,
};
use windows::core::{PCWSTR, PWSTR, Result, implement};

pub struct Apartment(bool);

impl Apartment {
    pub fn enter() -> Result<Self> {
        let should_uninit = unsafe {
            let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
            if hr.is_err() && hr != windows::Win32::Foundation::RPC_E_CHANGED_MODE {
                hr.ok()?;
            }
            hr.is_ok()
        };
        Ok(Self(should_uninit))
    }
}

impl Drop for Apartment {
    fn drop(&mut self) {
        if self.0 {
            unsafe { CoUninitialize() };
        }
    }
}

pub fn enumerator() -> Result<IMMDeviceEnumerator> {
    unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) }
}

pub fn endpoint(enumerator: &IMMDeviceEnumerator, id: Option<&str>) -> Result<IMMDevice> {
    unsafe {
        if let Some(id) = id {
            let id: Vec<u16> = id.encode_utf16().chain([0]).collect();
            enumerator.GetDevice(PCWSTR(id.as_ptr()))
        } else {
            enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)
        }
    }
}

pub fn id(device: &IMMDevice) -> Result<String> {
    unsafe { device.GetId().and_then(owned_string) }
}

pub fn friendly_name(device: &IMMDevice) -> Option<String> {
    unsafe {
        device
            .OpenPropertyStore(STGM_READ)
            .and_then(|properties| properties.GetValue(&PKEY_Device_FriendlyName))
            .and_then(|value| PropVariantToStringAlloc(&value))
            .and_then(owned_string)
            .ok()
    }
}

struct CoWaveFormatGuard(*mut WAVEFORMATEX);
impl Drop for CoWaveFormatGuard {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe { CoTaskMemFree(Some(self.0.cast())) };
        }
    }
}

pub fn query_mix_format(device: &IMMDevice) -> Option<(u32, u16, u16)> {
    unsafe {
        let client: IAudioClient = device.Activate(CLSCTX_ALL, None).ok()?;
        let ptr = client.GetMixFormat().ok()?;
        if ptr.is_null() {
            return None;
        }
        let _guard = CoWaveFormatGuard(ptr);
        let fmt = &*ptr;
        Some((fmt.nSamplesPerSec, fmt.nChannels, fmt.wBitsPerSample))
    }
}

fn owned_string(pointer: PWSTR) -> Result<String> {
    let value = unsafe { pointer.to_string() };
    unsafe { CoTaskMemFree(Some(pointer.0.cast())) };
    value.map_err(Into::into)
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioEndpointInfo {
    pub id: String,
    pub name: String,
    pub is_default: bool,
    pub mix_sample_rate_hz: Option<u32>,
    pub mix_channels: Option<u16>,
    pub mix_bits_per_sample: Option<u16>,
}

#[implement(IMMNotificationClient)]
struct Notifications(Arc<AtomicBool>);

#[allow(non_snake_case)]
impl IMMNotificationClient_Impl for Notifications_Impl {
    fn OnDeviceStateChanged(&self, _: &PCWSTR, _: DEVICE_STATE) -> Result<()> {
        self.changed()
    }
    fn OnDeviceAdded(&self, _: &PCWSTR) -> Result<()> {
        self.changed()
    }
    fn OnDeviceRemoved(&self, _: &PCWSTR) -> Result<()> {
        self.changed()
    }
    fn OnDefaultDeviceChanged(&self, flow: EDataFlow, role: ERole, _: &PCWSTR) -> Result<()> {
        if flow == eRender && role == eMultimedia {
            self.changed()?;
        }
        Ok(())
    }
    fn OnPropertyValueChanged(&self, _: &PCWSTR, key: &PROPERTYKEY) -> Result<()> {
        if *key == PKEY_Device_FriendlyName {
            self.changed()?;
        }
        Ok(())
    }
}

impl Notifications {
    fn changed(&self) -> Result<()> {
        self.0.store(true, Ordering::Release);
        Ok(())
    }
}

pub struct EndpointMonitor {
    enumerator: IMMDeviceEnumerator,
    callback: IMMNotificationClient,
    changed: Arc<AtomicBool>,
    _apartment: Apartment,
}

impl EndpointMonitor {
    pub fn new() -> Result<Self> {
        let apartment = Apartment::enter()?;
        let enumerator = enumerator()?;
        let changed = Arc::new(AtomicBool::new(false));
        let callback: IMMNotificationClient = Notifications(Arc::clone(&changed)).into();
        unsafe {
            enumerator.RegisterEndpointNotificationCallback(&callback)?;
        }
        Ok(Self {
            enumerator,
            callback,
            changed,
            _apartment: apartment,
        })
    }

    pub fn changed(&self) -> bool {
        self.changed.swap(false, Ordering::AcqRel)
    }

    pub fn default_id(&self) -> Option<String> {
        endpoint(&self.enumerator, None)
            .and_then(|device| id(&device))
            .ok()
    }

    pub fn list(&self) -> Result<Vec<AudioEndpointInfo>> {
        let default = self.default_id();
        let devices = unsafe {
            self.enumerator
                .EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?
        };
        let mut result = Vec::new();
        for i in 0..unsafe { devices.GetCount()? }.min(256) {
            let device = unsafe { devices.Item(i)? };
            let dev_id = id(&device)?;
            let name = friendly_name(&device).unwrap_or_else(|| dev_id.clone());
            let mix = query_mix_format(&device);
            result.push(AudioEndpointInfo {
                is_default: default.as_ref() == Some(&dev_id),
                id: dev_id,
                name,
                mix_sample_rate_hz: mix.map(|m| m.0),
                mix_channels: mix.map(|m| m.1),
                mix_bits_per_sample: mix.map(|m| m.2),
            });
        }
        Ok(result)
    }
}

impl Drop for EndpointMonitor {
    fn drop(&mut self) {
        let _ = unsafe {
            self.enumerator
                .UnregisterEndpointNotificationCallback(&self.callback)
        };
    }
}
