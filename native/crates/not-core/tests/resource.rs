use not_core::resource::{
    Mode, Pressure, ResourceBudgetManager, ResourcePolicyEngine, SOURCE_READ_AHEAD_BYTES,
};

#[test]
fn policy_debounces_pressure_and_holds_recovery() {
    let mut engine = ResourcePolicyEngine::default();
    assert_eq!(engine.sample(0, None), Mode::Conservative);
    assert_eq!(
        engine.sample(2_000, Some(Pressure::Normal)),
        Mode::Conservative
    );
    assert_eq!(
        engine.sample(2_500, Some(Pressure::Normal)),
        Mode::Conservative
    );
    assert_eq!(engine.sample(3_000, Some(Pressure::Normal)), Mode::Balanced);
    assert_eq!(
        engine.sample(3_500, Some(Pressure::Critical)),
        Mode::Balanced
    );
    assert_eq!(
        engine.sample(4_000, Some(Pressure::Critical)),
        Mode::Recovery
    );
    for now in [4_500, 5_000, 8_999] {
        assert_eq!(engine.sample(now, Some(Pressure::Normal)), Mode::Recovery);
    }
    assert_eq!(engine.sample(9_000, Some(Pressure::Normal)), Mode::Balanced);
    assert_eq!(
        engine.sample(8_000, Some(Pressure::Critical)),
        Mode::Balanced
    );
    for now in [9_500, 10_000] {
        assert_eq!(engine.sample(now, Some(Pressure::Normal)), Mode::Balanced);
    }
    assert_eq!(
        engine.sample(11_000, Some(Pressure::Normal)),
        Mode::Expanded
    );
    for now in [11_500, 12_000, 13_000] {
        engine.sample(now, None);
    }
    assert_eq!(engine.mode(), Mode::Conservative);
}

#[test]
fn pressure_preserves_active_pcm_and_staging_budgets() {
    let manager = ResourceBudgetManager::new(Mode::Recovery, 4, 4 * 1024 * 1024).unwrap();
    let [ring, scratch, source] = manager.entries(2 * 1024 * 1024, 1024, true).unwrap();
    assert_eq!(ring.priority, 0);
    assert_eq!(ring.allocated_bytes, 2 * 1024 * 1024);
    assert!(ring.target_bytes < ring.allocated_bytes);
    assert_eq!(scratch.priority, 1);
    assert_eq!(source.allocated_bytes, SOURCE_READ_AHEAD_BYTES);
    assert!(manager.entries(ring.max_bytes + 1, 0, false).is_none());
}

use not_core::resource::{
    AdpoCapabilities, AdpoDecision, AdpoPolicyEngine, AdpoProfile, AdpoStateSnapshot, HostState,
    LifecycleState, PlaybackState, PowerState, VisibilityState,
};

fn foreground() -> AdpoStateSnapshot {
    AdpoStateSnapshot {
        playback: PlaybackState::Stopped,
        visibility: VisibilityState::Foreground,
        power: PowerState::Ac,
        pressure: Pressure::Normal,
        host: HostState::Disabled,
        lifecycle: LifecycleState::Running,
    }
}

fn device(gib: u64) -> AdpoCapabilities {
    AdpoCapabilities {
        total_ram_bytes: Some(gib << 30),
        available_ram_bytes: Some(gib << 29),
        logical_cpus: Some(8),
    }
}

fn settled(s: AdpoStateSnapshot, c: AdpoCapabilities) -> AdpoDecision {
    let mut engine = AdpoPolicyEngine::default();
    engine.sample(0, s, c);
    engine.sample(2_000, s, c)
}

#[test]
fn adpo_sizes_background_work_from_ram_and_headroom() {
    for (gib, profile, workers) in [
        (4, AdpoProfile::Conservative, 1),
        (8, AdpoProfile::Conservative, 1),
        (16, AdpoProfile::Balanced, 3),
        (32, AdpoProfile::Expanded, 4),
    ] {
        let d = settled(foreground(), device(gib));
        assert_eq!((d.profile, d.background_concurrency), (profile, workers));
    }
    let low = AdpoCapabilities {
        available_ram_bytes: Some(2 << 30),
        ..device(32)
    };
    assert_eq!(settled(foreground(), low).background_concurrency, 1);
}

#[test]
fn adpo_unknown_inputs_each_limit_background_work() {
    for c in [
        AdpoCapabilities::default(),
        AdpoCapabilities {
            total_ram_bytes: None,
            ..device(32)
        },
        AdpoCapabilities {
            available_ram_bytes: None,
            ..device(32)
        },
        AdpoCapabilities {
            logical_cpus: None,
            ..device(32)
        },
    ] {
        assert_eq!(settled(foreground(), c).profile, AdpoProfile::Conservative);
    }
    assert_eq!(
        settled(
            AdpoStateSnapshot {
                power: PowerState::Unknown,
                ..foreground()
            },
            device(32)
        )
        .profile,
        AdpoProfile::Conservative
    );
}

#[test]
fn adpo_battery_tightens_immediately_and_ac_requires_stability() {
    let mut engine = AdpoPolicyEngine::default();
    let mut s = foreground();
    let c = device(32);
    engine.sample(0, s, c);
    assert_eq!(engine.sample(2000, s, c).profile, AdpoProfile::Expanded);
    s.power = PowerState::Battery;
    let battery = engine.sample(2001, s, c);
    assert_eq!(
        (battery.profile, battery.background_concurrency),
        (AdpoProfile::BatteryAware, 2)
    );
    assert!(battery.defer_speculative_work);
    s.power = PowerState::BatterySaver;
    assert_eq!(engine.sample(2002, s, c).background_concurrency, 1);
    s.power = PowerState::Ac;
    assert_eq!(engine.sample(3000, s, c).profile, AdpoProfile::BatteryAware);
    assert_eq!(engine.sample(7000, s, c).profile, AdpoProfile::BatteryAware);
    assert_eq!(engine.sample(7001, s, c).profile, AdpoProfile::Expanded);
}

#[test]
fn adpo_hidden_host_and_playback_have_independent_protection() {
    for visibility in [VisibilityState::Minimized, VisibilityState::Hidden] {
        for playback in [
            PlaybackState::Stopped,
            PlaybackState::Playing,
            PlaybackState::Buffering,
            PlaybackState::Seeking,
        ] {
            let d = settled(
                AdpoStateSnapshot {
                    visibility,
                    playback,
                    host: HostState::ActiveClientStreams,
                    ..foreground()
                },
                device(32),
            );
            assert!(d.protect_host_streams && d.reduce_ui_work && d.defer_speculative_work);
            assert_eq!(d.background_concurrency, 1);
            assert_eq!(d.protect_playback, playback != PlaybackState::Stopped);
        }
    }
}

#[test]
fn adpo_pressure_flaps_reset_dwell_and_stale_samples_cannot_promote() {
    let mut engine = AdpoPolicyEngine::default();
    let c = device(32);
    let normal = foreground();
    let critical = AdpoStateSnapshot {
        pressure: Pressure::Critical,
        ..normal
    };
    let recovered = engine.sample(100, critical, c);
    assert_eq!(recovered.profile, AdpoProfile::Recovery);
    for (time, state) in [
        (200, normal),
        (1000, critical),
        (3000, normal),
        (4800, critical),
        (4900, normal),
        (6899, normal),
    ] {
        assert_eq!(engine.sample(time, state, c).profile, AdpoProfile::Recovery);
    }
    assert_eq!(engine.sample(4000, critical, c), recovered);
    assert_eq!(
        engine.sample(6900, normal, c).profile,
        AdpoProfile::Expanded
    );
}
