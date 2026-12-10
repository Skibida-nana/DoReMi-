pub const SOURCE_READ_AHEAD_BYTES: usize = 64 * 1024;
pub const MAX_RING_BYTES: usize = 4 * 1024 * 1024;
pub const MAX_SCRATCH_BYTES: usize = 8 * 1024 * 1024;

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum Mode {
    #[default]
    Conservative,
    Balanced,
    Expanded,
    Recovery,
}

impl Mode {
    pub fn name(self) -> &'static str {
        match self {
            Self::Conservative => "conservative",
            Self::Balanced => "balanced",
            Self::Expanded => "expanded",
            Self::Recovery => "pressure-recovery",
        }
    }

    pub fn buffer_ms(self) -> u32 {
        match self {
            Self::Conservative => 200,
            Self::Balanced => 320,
            Self::Expanded => 500,
            Self::Recovery => 160,
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Pressure {
    Normal,
    Elevated,
    Critical,
}

#[derive(Default)]
pub struct ResourcePolicyEngine {
    mode: Mode,
    last_sample: Option<u64>,
    pressure: Option<Pressure>,
    consecutive: u8,
    changed_at: u64,
}

impl ResourcePolicyEngine {
    pub fn mode(&self) -> Mode {
        self.mode
    }

    pub fn sample(&mut self, now_ms: u64, pressure: Option<Pressure>) -> Mode {
        if self.last_sample.is_some_and(|last| now_ms <= last) {
            return self.mode;
        }
        self.last_sample = Some(now_ms);
        self.consecutive = if pressure == self.pressure {
            self.consecutive.saturating_add(1)
        } else {
            1
        };
        self.pressure = pressure;
        let elapsed = now_ms - self.changed_at;
        let next = match (pressure, self.mode) {
            (Some(Pressure::Critical), _) if elapsed >= 1_000 && self.consecutive >= 2 => {
                Mode::Recovery
            }
            (_, Mode::Recovery) if elapsed < 5_000 => return self.mode,
            (None | Some(Pressure::Elevated), _) if elapsed >= 2_000 && self.consecutive >= 3 => {
                Mode::Conservative
            }
            (Some(Pressure::Normal), Mode::Balanced)
                if elapsed >= 2_000 && self.consecutive >= 3 =>
            {
                Mode::Expanded
            }
            (Some(Pressure::Normal), Mode::Conservative | Mode::Recovery)
                if elapsed >= 2_000 && self.consecutive >= 3 =>
            {
                Mode::Balanced
            }
            _ => return self.mode,
        };
        if next != self.mode {
            self.mode = next;
            self.changed_at = now_ms;
            self.consecutive = 0;
        }
        self.mode
    }
}

#[derive(Clone, Copy, Debug)]
pub struct BudgetEntry {
    pub owner: &'static str,
    pub priority: u8,
    pub min_bytes: usize,
    pub target_bytes: usize,
    pub max_bytes: usize,
    pub allocated_bytes: usize,
    pub reclaim_policy: &'static str,
    pub reason: &'static str,
}

pub struct ResourceBudgetManager {
    ring_min: usize,
    ring_target: usize,
    scratch_max: usize,
    mode: Mode,
}

impl ResourceBudgetManager {
    pub fn new(mode: Mode, frame_bytes: usize, scratch_max: usize) -> Option<Self> {
        let ring_min = frame_bytes.checked_mul(4096)?;
        let ring_target = match mode {
            Mode::Recovery | Mode::Conservative => 1024 * 1024,
            Mode::Balanced => 2 * 1024 * 1024,
            Mode::Expanded => MAX_RING_BYTES,
        };
        if frame_bytes == 0 || ring_min > ring_target || scratch_max > MAX_SCRATCH_BYTES {
            return None;
        }
        Some(Self {
            ring_min,
            ring_target,
            scratch_max,
            mode,
        })
    }

    pub fn ring_target(&self) -> usize {
        self.ring_target
    }

    pub fn entries(
        &self,
        ring: usize,
        scratch: usize,
        source_open: bool,
    ) -> Option<[BudgetEntry; 3]> {
        if ring > MAX_RING_BYTES || scratch > self.scratch_max {
            return None;
        }
        Some([
            BudgetEntry {
                owner: "native.pcm-ring",
                priority: 0,
                min_bytes: self.ring_min,
                target_bytes: self.ring_target,
                max_bytes: MAX_RING_BYTES,
                allocated_bytes: ring,
                reclaim_policy: "protected",
                reason: "Live endpoint queue",
            },
            BudgetEntry {
                owner: "native.decoder-scratch",
                priority: 1,
                min_bytes: 0,
                target_bytes: if self.mode == Mode::Recovery {
                    0
                } else {
                    self.scratch_max
                },
                max_bytes: self.scratch_max,
                allocated_bytes: scratch,
                reclaim_policy: "on-idle",
                reason: "One decoded packet and partial frame cursor",
            },
            BudgetEntry {
                owner: "native.source-read-ahead",
                priority: 1,
                min_bytes: SOURCE_READ_AHEAD_BYTES,
                target_bytes: SOURCE_READ_AHEAD_BYTES,
                max_bytes: SOURCE_READ_AHEAD_BYTES,
                allocated_bytes: if source_open {
                    SOURCE_READ_AHEAD_BYTES
                } else {
                    0
                },
                reclaim_policy: "protected",
                reason: "Decoder media stream cache",
            },
        ])
    }
}

/// Independent inputs to the portable ADPO policy (contract v1).
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PlaybackState {
    Stopped,
    Playing,
    Paused,
    Buffering,
    Seeking,
}
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum VisibilityState {
    Foreground,
    Minimized,
    Hidden,
    MiniPlayerVisible,
    MultipleWindowsVisible,
}
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PowerState {
    Ac,
    Battery,
    BatterySaver,
    Unknown,
}
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum HostState {
    Disabled,
    Standby,
    Active,
    ActiveClientStreams,
}
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum LifecycleState {
    Starting,
    Running,
    Suspending,
    Resuming,
    ShuttingDown,
}

#[derive(Clone, Copy, Debug)]
pub struct AdpoStateSnapshot {
    pub playback: PlaybackState,
    pub visibility: VisibilityState,
    pub power: PowerState,
    pub pressure: Pressure,
    pub host: HostState,
    pub lifecycle: LifecycleState,
}

/// Provider-normalized measurements. Missing or unusable readings map to None.
#[derive(Clone, Copy, Debug, Default)]
pub struct AdpoCapabilities {
    pub total_ram_bytes: Option<u64>,
    pub available_ram_bytes: Option<u64>,
    pub logical_cpus: Option<u32>,
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum AdpoProfile {
    #[default]
    Conservative,
    Balanced,
    Expanded,
    Recovery,
    BatteryAware,
}

impl AdpoProfile {
    fn target(s: AdpoStateSnapshot, c: AdpoCapabilities) -> Self {
        const GIB: u64 = 1 << 30;
        let total = c.total_ram_bytes.unwrap_or(0);
        let available = c.available_ram_bytes.unwrap_or(0);
        let cpus = c.logical_cpus.unwrap_or(0);
        if s.pressure == Pressure::Critical {
            Self::Recovery
        } else if total <= 8 * GIB
            || available <= 2 * GIB
            || available > total
            || cpus < 2
            || s.pressure == Pressure::Elevated
            || s.power == PowerState::Unknown
            || s.lifecycle != LifecycleState::Running
        {
            Self::Conservative
        } else if matches!(s.power, PowerState::Battery | PowerState::BatterySaver) {
            Self::BatteryAware
        } else if total >= 32 * GIB && available >= 8 * GIB && cpus >= 8 {
            Self::Expanded
        } else {
            Self::Balanced
        }
    }

    fn workers(self) -> u8 {
        match self {
            Self::Recovery | Self::Conservative => 1,
            Self::BatteryAware => 2,
            Self::Balanced => 3,
            Self::Expanded => 4,
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct AdpoDecision {
    pub profile: AdpoProfile,
    pub background_concurrency: u8,
    pub defer_speculative_work: bool,
    pub reduce_ui_work: bool,
    pub protect_playback: bool,
    pub protect_host_streams: bool,
}

#[derive(Default)]
pub struct AdpoPolicyEngine {
    profile: AdpoProfile,
    pending: Option<(AdpoProfile, u64)>,
    changed_at: Option<u64>,
    last: Option<(u64, AdpoDecision)>,
}

impl AdpoPolicyEngine {
    pub fn sample(
        &mut self,
        now_ms: u64,
        s: AdpoStateSnapshot,
        c: AdpoCapabilities,
    ) -> AdpoDecision {
        if let Some((last_ms, decision)) = self.last
            && now_ms <= last_ms
        {
            return decision;
        }
        let target = AdpoProfile::target(s, c);
        if target == self.profile {
            self.pending = None;
        } else {
            let since = match self.pending {
                Some((pending, since)) if pending == target => since,
                _ => now_ms,
            };
            let tighten =
                target == AdpoProfile::Recovery || target.workers() < self.profile.workers();
            let rested = self.changed_at.is_none_or(|last| now_ms - last >= 5_000);
            if tighten || (rested && now_ms - since >= 2_000) {
                self.profile = target;
                self.changed_at = Some(now_ms);
                self.pending = None;
            } else {
                self.pending = Some((target, since));
            }
        }
        let hidden = matches!(
            s.visibility,
            VisibilityState::Minimized | VisibilityState::Hidden
        );
        let streaming = s.host == HostState::ActiveClientStreams;
        let protect_playback = matches!(
            s.playback,
            PlaybackState::Playing | PlaybackState::Buffering | PlaybackState::Seeking
        );
        let cap_background = hidden || streaming || s.power == PowerState::BatterySaver;
        let decision = AdpoDecision {
            profile: self.profile,
            background_concurrency: if cap_background {
                1
            } else {
                self.profile.workers()
            },
            reduce_ui_work: hidden,
            defer_speculative_work: cap_background
                || self.profile.workers() <= 2
                || matches!(
                    s.playback,
                    PlaybackState::Buffering | PlaybackState::Seeking
                ),
            protect_playback,
            protect_host_streams: streaming,
        };
        self.last = Some((now_ms, decision));
        decision
    }
}
