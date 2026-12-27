# NỐT 2.0 — M03 Typed Platform Adapter Matrix (`NOT_2_0_M03_PLATFORM_ADAPTER_MATRIX.md`)

- **Checkpoint:** `M03-R07` (`tauri-m03/src-tauri/src/{commands.rs,m03.rs}` ↔ `tauri-m03/src/api/{contracts.ts,tauri-adapter.ts,tauri-lossless-api.ts}`)
- **Strict Type Safety:** `tsc --noEmit` passes with **0 errors**, zero `any` types in `contracts.ts` / `tauri-adapter.ts`, and zero mock success responses for unimplemented domains.

## 1. Ported M03 IPC Commands & Channels

| Domain | Rust Commands / Channels | TypeScript Adapter (`notTauriApi`) | Status |
|---|---|---|---|
| **Playback & Queue** | `audio_load_queue`, `audio_play/pause/resume/stop/seek/next/previous`, `audio_transport(request_id)`, `audio_set_volume`, `audio_set_repeat_mode`, `audio_set_sleep_timer`, `audio_get_snapshot` | `loadQueue`, `transport`, `play/pause/resume/stop/seek/next/previous`, `setVolume`, `setRepeatMode`, `setSleepTimer`, `getPlaybackSnapshot` | **IMPLEMENTED_M03** |
| **WASAPI & Devices** | `audio_list_devices`, `audio_set_output_config`, `audio_get_signal_path` | `listDevices`, `setOutputConfig`, `getSignalPath` | **IMPLEMENTED_M03** |
| **DSP & Quick EQ A/B** | `audio_list_eq_presets`, `audio_set_eq_enabled`, `audio_set_eq_slot`, `audio_apply_eq_preset`, `audio_set_dsp_state`, `audio_set_fade`, `audio_set_replay_gain`, `audio_set_resource_mode` | `listEqPresets`, `setEqEnabled`, `setEqSlot`, `applyEqPreset`, `setDspState`, `setFade`, `setReplayGain`, `setResourceMode` | **IMPLEMENTED_M03** |
| **Waveform, Telemetry & ACRA** | `audio_get_waveform_cancellable`, `audio_cancel_waveform`, `audio_subscribe_telemetry` (`Channel<TelemetryFrame>`), `audio_unsubscribe_telemetry`, `audio_set_telemetry_enabled`, `audio_analyze_spectrum` (`Channel<AnalyzeProgressDto>`), `audio_cancel_analyze`, `audio_verify_reference` | `getWaveformPeaks`, `cancelWaveform`, `subscribeTelemetry`, `setTelemetryEnabled`, `analyzeSpectrum`, `cancelAnalyzeSpectrum`, `verifyReferencePcm` | **IMPLEMENTED_M03** |
| **Desktop Shell & MiniPlayer** | `get_shell_info`, `window_action`, `shutdown_app`, `pick_audio_path`, `list_fixture_files`, `mini_player_get_state/open/close/set_mode/set_always_on_top/focus_main`, `system_get_appearance`, `shell_get_preferences`, `shell_save_preferences`, `shell_consume_external_files`, `shell_report_render_ready` | `getShellInfo`, `windowAction`, `shutdownApp`, `pickAudioFile`, `pickFolder`, `listFixtureFiles`, `miniPlayer*`, `getSystemAppearance`, `getShellPreferences`, `saveShellPreferences`, `consumeExternalFiles`, `reportRenderReady` | **IMPLEMENTED_M03** |
| **Security & Domain Gates** | `security_probe_isolation_guard`, `security_probe_audio_path`, `feature_get_domain_status`, `feature_assert_not_frozen` | `probeIsolationGuard`, `probeAudioPath`, `getFeatureDomainStatus`, `assertFeatureNotFrozen` | **IMPLEMENTED_M03** |
| **Events** | `playback:event`, `shell:single-instance`, `shell:tray-action`, `shell:media-shortcut`, `shell:external-files`, `shell:smtc-button` | `onPlaybackEvent`, `onSingleInstance`, `onTrayAction`, `onMediaShortcut`, `onExternalFiles`, `onSmtcButton` | **IMPLEMENTED_M03** |

## 2. Explicit M04 / M05 / Frozen Boundaries
- `sqlite-library-queue-persistence`: `DEFERRED_M04` (QA fixtures only in M03; production DB untouched).
- `host-client-lan`: `DEFERRED_M05`.
- `wan-google-drive-recap`: `FEATURE_FROZEN` (`feature_assert_not_frozen` actively blocks `"wan"`, `"google-drive"`, `"gdrive"`, `"recap"`, `"cloud-drive"`).
- **Protected 23 Electron Channels:** Preserved untouched in Electron baseline (`electron/` and `src/shared/types/ipc.ts`) pending M04/M05/M06 disposition.
