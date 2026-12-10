use std::time::Instant;

use napi::{Error, Result};
use napi_derive::napi;
use not_core::resource::{BudgetEntry, Pressure, ResourcePolicyEngine};

#[napi]
pub struct AudioResourcePolicy {
    engine: ResourcePolicyEngine,
    started: Instant,
}

#[napi]
impl AudioResourcePolicy {
    #[napi(constructor)]
    pub fn new() -> Self {
        Self {
            engine: ResourcePolicyEngine::default(),
            started: Instant::now(),
        }
    }

    #[napi]
    pub fn sample(&mut self, pressure: Option<String>) -> Result<String> {
        let pressure = match pressure.as_deref() {
            None => None,
            Some("normal") => Some(Pressure::Normal),
            Some("elevated") => Some(Pressure::Elevated),
            Some("critical") => Some(Pressure::Critical),
            _ => return Err(Error::from_reason("INVALID_REQUEST")),
        };
        let ms = u64::try_from(self.started.elapsed().as_millis()).unwrap_or(u64::MAX);
        Ok(self.engine.sample(ms, pressure).name().into())
    }
}

impl Default for AudioResourcePolicy {
    fn default() -> Self {
        Self::new()
    }
}

#[napi(object)]
pub struct NativeBudgetEntry {
    pub owner: String,
    pub priority: u32,
    pub min_bytes: u32,
    pub target_bytes: u32,
    pub max_bytes: u32,
    pub allocated_bytes: u32,
    pub reclaim_policy: String,
    pub reason: String,
}

impl From<BudgetEntry> for NativeBudgetEntry {
    fn from(entry: BudgetEntry) -> Self {
        Self {
            owner: entry.owner.into(),
            priority: u32::from(entry.priority),
            min_bytes: entry.min_bytes as u32,
            target_bytes: entry.target_bytes as u32,
            max_bytes: entry.max_bytes as u32,
            allocated_bytes: entry.allocated_bytes as u32,
            reclaim_policy: entry.reclaim_policy.into(),
            reason: entry.reason.into(),
        }
    }
}

#[napi(object)]
pub struct NativeBufferTelemetry {
    pub generation: f64,
    pub revision: f64,
    pub state: String,
    pub occupancy_frames: u32,
    pub capacity_frames: u32,
    pub low_watermark_frames: u32,
    pub high_watermark_frames: u32,
    pub underruns: f64,
    pub rebuffer_count: f64,
    pub seek_cancellations: f64,
    pub stale_rejections: f64,
    pub bytes_read: f64,
    pub bytes_reused: f64,
}

#[napi(object)]
pub struct NativeTrackMetrics {
    pub buffer: NativeBufferTelemetry,
    pub budgets: Vec<NativeBudgetEntry>,
}

pub fn counter(value: u64) -> f64 {
    value.min(9_007_199_254_740_991) as f64
}
