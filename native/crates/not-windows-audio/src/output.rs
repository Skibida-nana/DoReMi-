use std::{
    collections::VecDeque,
    sync::{
        Arc,
        atomic::{AtomicBool, AtomicU8, AtomicU64, Ordering},
        mpsc,
    },
    thread::{self, JoinHandle},
    time::Duration,
};

use not_audio::{PcmConsumer, PcmFormat, SampleEncoding};
use serde::{Deserialize, Serialize};
use windows::{
    Win32::{
        Foundation::{CloseHandle, HANDLE, WAIT_OBJECT_0, WAIT_TIMEOUT},
        Media::Audio::*,
        System::{
            Com::CLSCTX_ALL,
            Threading::{
                AvRevertMmThreadCharacteristics, AvSetMmThreadCharacteristicsW, CreateEventW,
                WaitForSingleObject,
            },
        },
    },
    core::{Error, GUID, HRESULT, w},
};

use super::{
    dsp::RenderDsp,
    endpoint::{self, Apartment},
};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Shared,
    Exclusive,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[repr(u8)]
pub enum OutputError {
    Failed = 1,
    DeviceNotFound,
    DeviceInUse,
    DeviceInvalidated,
    UnsupportedFormat,
    ActivationTimeout,
}

impl OutputError {
    pub fn code(self) -> &'static str {
        match self {
            Self::Failed => "OUTPUT_FAILED",
            Self::DeviceNotFound => "DEVICE_NOT_FOUND",
            Self::DeviceInUse => "DEVICE_IN_USE",
            Self::DeviceInvalidated => "DEVICE_INVALIDATED",
            Self::UnsupportedFormat => "OUTPUT_FORMAT_UNSUPPORTED",
            Self::ActivationTimeout => "OUTPUT_ACTIVATION_TIMEOUT",
        }
    }

    fn from_status(status: HRESULT) -> Self {
        match status {
            AUDCLNT_E_DEVICE_IN_USE | AUDCLNT_E_EXCLUSIVE_MODE_NOT_ALLOWED => Self::DeviceInUse,
            AUDCLNT_E_DEVICE_INVALIDATED | AUDCLNT_E_RESOURCES_INVALIDATED => {
                Self::DeviceInvalidated
            }
            AUDCLNT_E_UNSUPPORTED_FORMAT => Self::UnsupportedFormat,
            _ => Self::Failed,
        }
    }
}

impl From<Error> for OutputError {
    fn from(error: Error) -> Self {
        Self::from_status(error.code())
    }
}

type Result<T> = std::result::Result<T, OutputError>;

#[derive(Default)]
struct Control {
    stop: AtomicBool,
    eof: AtomicBool,
    drained: AtomicBool,
    starvation: AtomicBool,
    underruns: AtomicU64,
    recovery_frames: usize,
    played: AtomicU64,
    failure: AtomicU8,
}

pub struct Output {
    thread: Option<JoinHandle<()>>,
    control: Arc<Control>,
    pub mode: Mode,
    pub device: String,
    pub device_name: Option<String>,
    pub buffer_frames: u32,
    pub fallback: Option<OutputError>,
}

pub struct RenderSource {
    pub consumer: PcmConsumer,
    pub format: PcmFormat,
    pub dsp: Option<RenderDsp>,
}

struct ReadyInfo {
    mode: Mode,
    device_id: String,
    device_name: Option<String>,
    buffer_frames: u32,
    fallback: Option<OutputError>,
}

impl Output {
    /// Starts WASAPI render thread. Activation timeout returns `Err(OutputError::ActivationTimeout)`
    /// gracefully instead of calling `std::process::abort()` so in-process Tauri never crashes.
    pub fn start(
        source: RenderSource,
        device: Option<String>,
        mode: Mode,
        fallback: bool,
        eof: bool,
        recovery_frames: usize,
    ) -> Result<Self> {
        let control = Arc::new(Control {
            recovery_frames,
            ..Control::default()
        });
        control.eof.store(eof, Ordering::Release);
        let shared = Arc::clone(&control);
        let (ready, reply) = mpsc::sync_channel(1);
        let thread = thread::Builder::new()
            .name("not-wasapi-render".into())
            .spawn(move || {
                let mut announced = false;
                let result = run(
                    source,
                    device.as_deref(),
                    mode,
                    fallback,
                    &shared,
                    |state| {
                        announced = ready.send(Ok(state)).is_ok();
                        announced
                    },
                );
                if let Err(error) = result {
                    if announced {
                        shared.failure.store(error as u8, Ordering::Release);
                    } else {
                        let _ = ready.send(Err(error));
                    }
                }
            })
            .map_err(|_| OutputError::Failed)?;
        match reply.recv_timeout(Duration::from_secs(2)) {
            Ok(Ok(info)) => Ok(Self {
                thread: Some(thread),
                control,
                mode: info.mode,
                device: info.device_id,
                device_name: info.device_name,
                buffer_frames: info.buffer_frames,
                fallback: info.fallback,
            }),
            Ok(Err(error)) => {
                let _ = thread.join();
                Err(error)
            }
            Err(_) => {
                control.stop.store(true, Ordering::Release);
                Err(OutputError::ActivationTimeout)
            }
        }
    }

    pub fn finish_input(&self) {
        self.control.eof.store(true, Ordering::Release);
    }
    pub fn played(&self) -> u64 {
        self.control.played.load(Ordering::Acquire)
    }
    pub fn drained(&self) -> bool {
        self.control.drained.load(Ordering::Acquire)
    }
    pub fn buffering(&self) -> bool {
        self.control.starvation.load(Ordering::Acquire)
    }
    pub fn underruns(&self) -> u64 {
        self.control.underruns.load(Ordering::Acquire)
    }
    pub fn failure(&self) -> Option<OutputError> {
        match self.control.failure.load(Ordering::Acquire) {
            0 => None,
            x if x == OutputError::DeviceNotFound as u8 => Some(OutputError::DeviceNotFound),
            x if x == OutputError::DeviceInUse as u8 => Some(OutputError::DeviceInUse),
            x if x == OutputError::DeviceInvalidated as u8 => Some(OutputError::DeviceInvalidated),
            x if x == OutputError::UnsupportedFormat as u8 => Some(OutputError::UnsupportedFormat),
            x if x == OutputError::ActivationTimeout as u8 => Some(OutputError::ActivationTimeout),
            _ => Some(OutputError::Failed),
        }
    }

    pub fn stop(&mut self) -> u64 {
        self.control.stop.store(true, Ordering::Release);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
        self.played()
    }
}

impl Drop for Output {
    fn drop(&mut self) {
        self.control.stop.store(true, Ordering::Release);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

struct Event(HANDLE);
impl Drop for Event {
    fn drop(&mut self) {
        let _ = unsafe { CloseHandle(self.0) };
    }
}

struct Mmcss(HANDLE);
impl Drop for Mmcss {
    fn drop(&mut self) {
        let _ = unsafe { AvRevertMmThreadCharacteristics(self.0) };
    }
}

struct Stream {
    client: IAudioClient,
    writer: IAudioRenderClient,
    event: Event,
    frames: u32,
    mode: Mode,
}

const MAX_PENDING_SEGMENTS: usize = 32;

struct SubmittedFrames {
    pending: VecDeque<(u64, u64)>,
    next: u64,
    consumed: u64,
}

impl SubmittedFrames {
    fn new() -> Self {
        Self {
            pending: VecDeque::with_capacity(MAX_PENDING_SEGMENTS),
            next: 0,
            consumed: 0,
        }
    }

    fn push(&mut self, buffer_frames: u32, audio_frames: u32) -> Result<()> {
        if audio_frames > 0 {
            if self.pending.len() >= MAX_PENDING_SEGMENTS {
                return Err(OutputError::Failed);
            }
            self.pending
                .push_back((self.next, self.next + u64::from(audio_frames)));
        }
        self.next += u64::from(buffer_frames);
        Ok(())
    }

    fn played(&mut self, cursor: u64) -> u64 {
        while let Some(&(start, end)) = self.pending.front() {
            if cursor < end {
                return self.consumed + cursor.saturating_sub(start);
            }
            self.pending.pop_front();
            self.consumed += end - start;
        }
        self.consumed
    }
}

struct ExclusiveClock {
    clock: IAudioClock,
    frequency: u64,
    segments: SubmittedFrames,
}

impl ExclusiveClock {
    fn new(client: &IAudioClient) -> Result<Self> {
        let clock: IAudioClock = unsafe { client.GetService()? };
        let frequency = unsafe { clock.GetFrequency()? };
        if frequency == 0 {
            return Err(OutputError::Failed);
        }
        Ok(Self {
            clock,
            frequency,
            segments: SubmittedFrames::new(),
        })
    }

    fn played(&mut self, rate: u32) -> Result<u64> {
        let mut position = 0;
        unsafe {
            self.clock.GetPosition(&mut position, None)?;
        }
        let frames = u128::from(position) * u128::from(rate) / u128::from(self.frequency);
        Ok(self
            .segments
            .played(u64::try_from(frames).unwrap_or(u64::MAX)))
    }
}

impl Drop for Stream {
    fn drop(&mut self) {
        let _ = unsafe { self.client.Stop() };
    }
}

fn initialize(device: &IMMDevice, format: PcmFormat, mode: Mode) -> Result<Stream> {
    let wave = wave_format(format).ok_or(OutputError::UnsupportedFormat)?;
    let mut client: IAudioClient = unsafe { device.Activate(CLSCTX_ALL, None)? };
    let event = Event(unsafe { CreateEventW(None, false, false, None)? });
    let flags = AUDCLNT_STREAMFLAGS_EVENTCALLBACK;
    unsafe {
        if mode == Mode::Exclusive {
            let supported =
                client.IsFormatSupported(AUDCLNT_SHAREMODE_EXCLUSIVE, &wave.Format, None);
            if supported.0 != 0 {
                return Err(if supported.is_err() {
                    OutputError::from_status(supported)
                } else {
                    OutputError::UnsupportedFormat
                });
            }
            let mut period = 0;
            client.GetDevicePeriod(Some(&mut period), None)?;
            let result = client.Initialize(
                AUDCLNT_SHAREMODE_EXCLUSIVE,
                flags,
                period,
                period,
                &wave.Format,
                None,
            );
            if matches!(result, Err(ref error) if error.code() == AUDCLNT_E_BUFFER_SIZE_NOT_ALIGNED)
            {
                let frames = i64::from(client.GetBufferSize()?);
                let rate = i64::from(format.sample_rate_hz());
                let period = (frames * 10_000_000 + rate / 2) / rate;
                drop(client);
                client = device.Activate(CLSCTX_ALL, None)?;
                client.Initialize(
                    AUDCLNT_SHAREMODE_EXCLUSIVE,
                    flags,
                    period,
                    period,
                    &wave.Format,
                    None,
                )?;
            } else {
                result?;
            }
        } else {
            client.Initialize(
                AUDCLNT_SHAREMODE_SHARED,
                flags
                    | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM
                    | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY,
                0,
                0,
                &wave.Format,
                None,
            )?;
        }
        let frames = client.GetBufferSize()?;
        if frames == 0 {
            return Err(OutputError::Failed);
        }
        client.SetEventHandle(event.0)?;
        let writer = client.GetService()?;
        Ok(Stream {
            client,
            writer,
            event,
            frames,
            mode,
        })
    }
}

fn run(
    mut source: RenderSource,
    id: Option<&str>,
    requested: Mode,
    allow_fallback: bool,
    control: &Control,
    ready: impl FnOnce(ReadyInfo) -> bool,
) -> Result<()> {
    let format = source.format;
    let _apartment = Apartment::enter()?;
    let enumerator = endpoint::enumerator()?;
    let device = endpoint::endpoint(&enumerator, id).map_err(|err| {
        let classified = OutputError::from(err);
        if classified == OutputError::Failed {
            OutputError::DeviceNotFound
        } else {
            classified
        }
    })?;
    let device_id = endpoint::id(&device)?;
    let device_name = endpoint::friendly_name(&device);
    let (stream, fallback) = match initialize(&device, format, requested) {
        Ok(stream) => (stream, None),
        Err(error)
            if requested == Mode::Exclusive
                && allow_fallback
                && matches!(
                    error,
                    OutputError::DeviceInUse | OutputError::UnsupportedFormat
                ) =>
        {
            (initialize(&device, format, Mode::Shared)?, Some(error))
        }
        Err(error) => return Err(error),
    };
    let mode = stream.mode;
    let buffer_frames = stream.frames;
    let mut exclusive_clock = if mode == Mode::Exclusive {
        Some(ExclusiveClock::new(&stream.client)?)
    } else {
        None
    };
    let mut submitted = 0u64;
    let mut played = 0u64;
    let initial = stream.frames.min(source.consumer.available() as u32);
    if initial > 0 || mode == Mode::Exclusive {
        let frames = if mode == Mode::Exclusive {
            stream.frames
        } else {
            initial
        };
        let queued = source.submit(&stream.writer, frames, false)?;
        if let Some(clock) = &mut exclusive_clock {
            clock.segments.push(frames, queued)?;
        }
        submitted += u64::from(queued);
    }
    unsafe {
        stream.client.Start()?;
    }
    if !ready(ReadyInfo {
        mode,
        device_id,
        device_name,
        buffer_frames,
        fallback,
    }) {
        return Ok(());
    }
    let _mmcss = unsafe { AvSetMmThreadCharacteristicsW(w!("Audio"), &mut 0) }
        .ok()
        .map(Mmcss);
    let mut timeouts = 0;
    while !control.stop.load(Ordering::Acquire) {
        match unsafe { WaitForSingleObject(stream.event.0, 100) } {
            WAIT_OBJECT_0 => timeouts = 0,
            WAIT_TIMEOUT if timeouts < 9 => {
                timeouts += 1;
                continue;
            }
            _ => return Err(OutputError::Failed),
        }
        let available = if let Some(clock) = &mut exclusive_clock {
            played = played.max(clock.played(format.sample_rate_hz())?);
            stream.frames
        } else {
            let padding = unsafe { stream.client.GetCurrentPadding()? };
            played = played.max(submitted.saturating_sub(u64::from(padding)));
            stream.frames.saturating_sub(padding)
        };
        control.played.store(played, Ordering::Release);
        let waiting = source.consumer.available();
        let eof = control.eof.load(Ordering::Acquire);
        if eof && waiting == 0 && played == submitted {
            control.drained.store(true, Ordering::Release);
            break;
        }
        let was_starved = control.starvation.load(Ordering::Relaxed);
        let starved = !eof
            && if was_starved {
                waiting < control.recovery_frames
            } else {
                waiting == 0 && played == submitted
            };
        if starved && !was_starved {
            let count = control.underruns.load(Ordering::Relaxed);
            control
                .underruns
                .store(count.saturating_add(1), Ordering::Release);
        }
        control.starvation.store(starved, Ordering::Release);
        let frames = if mode == Mode::Exclusive {
            available
        } else if starved {
            0
        } else {
            available.min(waiting as u32)
        };
        if frames > 0 {
            let queued = source.submit(&stream.writer, frames, starved)?;
            if let Some(clock) = &mut exclusive_clock {
                clock.segments.push(frames, queued)?;
            }
            submitted += u64::from(queued);
        }
    }
    if unsafe { stream.client.Stop() }.is_ok() {
        let final_played = if let Some(clock) = &mut exclusive_clock {
            clock.played(format.sample_rate_hz())
        } else {
            unsafe { stream.client.GetCurrentPadding() }
                .map(|padding| submitted.saturating_sub(u64::from(padding)))
                .map_err(Into::into)
        };
        if let Ok(frames) = final_played {
            control
                .played
                .store(played.max(frames).min(submitted), Ordering::Release);
        }
    }
    Ok(())
}

impl RenderSource {
    fn submit(&mut self, writer: &IAudioRenderClient, frames: u32, starved: bool) -> Result<u32> {
        let frame_bytes = self.format.frame_bytes();
        let pointer = unsafe { writer.GetBuffer(frames)? };
        let buffer =
            unsafe { std::slice::from_raw_parts_mut(pointer, frames as usize * frame_bytes) };
        let copied = if starved {
            0
        } else {
            self.consumer.read(buffer)
        };
        let (audio, padding) = buffer.split_at_mut(copied * frame_bytes);
        if let Some(dsp) = &mut self.dsp {
            dsp.process(audio);
        }
        padding.fill(0);
        unsafe {
            writer.ReleaseBuffer(frames, 0)?;
        }
        Ok(copied as u32)
    }
}

fn wave_format(format: PcmFormat) -> Option<WAVEFORMATEXTENSIBLE> {
    let bytes = format.frame_bytes() as u16;
    let (container, valid, tag) = match format.encoding() {
        SampleEncoding::Int16 => (16, 16, 1),
        SampleEncoding::Int24Packed => (24, 24, 1),
        SampleEncoding::Int24In32 => (32, 24, 1),
        SampleEncoding::Int32 => (32, 32, 1),
        SampleEncoding::Float32 => (32, 32, 3),
    };
    let channel_mask = match format.channel_mask() {
        0 if format.channels() == 1 => 0x4,
        0 if format.channels() == 2 => 0x3,
        other => other,
    };
    Some(WAVEFORMATEXTENSIBLE {
        Format: WAVEFORMATEX {
            wFormatTag: 0xfffe,
            nChannels: format.channels(),
            nSamplesPerSec: format.sample_rate_hz(),
            nAvgBytesPerSec: format.sample_rate_hz().checked_mul(u32::from(bytes))?,
            nBlockAlign: bytes,
            wBitsPerSample: container,
            cbSize: 22,
        },
        Samples: WAVEFORMATEXTENSIBLE_0 {
            wValidBitsPerSample: valid,
        },
        dwChannelMask: channel_mask,
        SubFormat: GUID::from_u128((tag << 96) | 0x0000_0000_0000_0010_8000_00aa_0038_9b71),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pcm_guid_and_hresult_mapping() {
        let format =
            wave_format(PcmFormat::new(96_000, 2, 3, SampleEncoding::Int24In32).unwrap()).unwrap();
        let guid = format.SubFormat;
        let stride = format.Format.nBlockAlign;
        assert_eq!(
            guid,
            GUID::from_u128(0x00000001_0000_0010_8000_00aa00389b71)
        );
        assert_eq!(stride, 8);
        assert_eq!(
            OutputError::from_status(AUDCLNT_E_DEVICE_IN_USE),
            OutputError::DeviceInUse
        );
        assert_eq!(
            OutputError::from_status(AUDCLNT_E_DEVICE_INVALIDATED),
            OutputError::DeviceInvalidated
        );
        assert_eq!(
            OutputError::from_status(AUDCLNT_E_UNSUPPORTED_FORMAT),
            OutputError::UnsupportedFormat
        );
    }

    #[test]
    fn exclusive_clock_excludes_padding_and_underruns() {
        let mut frames = SubmittedFrames::new();
        frames.push(10, 8).unwrap();
        frames.push(10, 0).unwrap();
        frames.push(10, 5).unwrap();
        assert_eq!(frames.played(5), 5);
        assert_eq!(frames.played(10), 8);
        assert_eq!(frames.played(19), 8);
        assert_eq!(frames.played(22), 10);
        assert_eq!(frames.played(100), 13);
    }
}
