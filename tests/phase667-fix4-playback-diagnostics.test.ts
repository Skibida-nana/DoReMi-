import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { build } from 'esbuild';
import { IPC_CHANNELS } from '../src/shared/contracts/channels';
import type { RegisterIpcOptions } from '../src/main/ipc/register-ipc';
import type { ClientDiagnosticsSnapshot, ConnectDiagnosticsSnapshot } from '../src/shared/types/connect';
import type { RuntimeDiagnosticsIdentity } from '../src/shared/types/diagnostics';
import type { LosslessDesktopApi } from '../src/shared/types/ipc';
import type { TrackRecord } from '../src/shared/types/track';
import { AudioEngine, type AudioElementLike } from '../src/renderer/src/player/audio-engine';
import {
  buildPlaybackTraceReport,
  exportPlaybackTraceReport,
  playbackTrace,
} from '../src/renderer/src/player/playback-trace';
import { ConnectStore } from '../src/renderer/src/stores/connect-store-core';

class TestAudio extends EventTarget implements AudioElementLike {
  src = '';
  currentTime = 0;
  duration = 240;
  volume = 1;
  muted = false;
  preload = '';
  paused = true;
  ended = false;
  seeking = false;
  readyState = 4;
  playbackRate = 1;
  error = null;

  load() {
    this.currentTime = 0;
    this.dispatchEvent(new Event('loadedmetadata'));
    this.dispatchEvent(new Event('canplay'));
  }

  async play() {
    this.paused = false;
    this.ended = false;
    this.dispatchEvent(new Event('playing'));
  }

  pause() {
    this.paused = true;
  }
}

const localTrack = {
  id: '82ebcfa5-1906-4345-8b2a-9294576af07e',
  status: 'available',
  container: 'FLAC',
  original_path: 'C:\\Users\\PrivateName\\Music\\PrivateTrack.flac',
  title: 'PrivateTrack',
  artist: 'PrivateArtist',
  album: 'PrivateAlbum',
  duration_ms: 240_000,
} as TrackRecord;

afterEach(() => playbackTrace.reset());

test('offline lifecycle keeps the stopped recording and marks only a successful local export', async (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const identity: RuntimeDiagnosticsIdentity = {
    appVersion: '1.0.0-rc.9', buildId: 'fixture-123', sourceRevision: 'abcdef123456',
    runtimeMode: 'development', electronVersion: '39.0.0', chromeVersion: '142.0.0.0',
    osPlatform: 'win32', osRelease: '10.0.26100', hardwareAccelerationEnabled: true,
    diagnosticProfileMode: 'isolated', gpuDisabledDiagnostic: false,
    gpuFeatureStatus: { gpu_compositing: 'enabled' }, backgroundThrottlingDisabled: false,
    allowlistedSwitches: ['disable-gpu-compositing'],
  };
  const exportedReports: ReturnType<typeof buildPlaybackTraceReport>[] = [];
  let canceled = true;
  const api: Partial<LosslessDesktopApi> = {
    getRuntimeDiagnosticsIdentity: async () => identity,
    exportPlaybackDiagnosticsJson: async ({ reportJson }) => {
      exportedReports.push(JSON.parse(reportJson));
      return canceled ? { canceled } : { canceled, savedFilePath: 'C:\\Local\\report.json' };
    },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { losslessApi: api } });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });

  assert.equal(playbackTrace.getSnapshot().state, 'idle');
  assert.equal(buildPlaybackTraceReport().exportKind, 'connection-snapshot-only');
  playbackTrace.start();
  assert.equal(playbackTrace.getSnapshot().state, 'recording');
  assert.equal(playbackTrace.getSnapshot().hasUnsavedSession, false);
  playbackTrace.add('playback-state', { playbackIntent: true, codec: 'flac', trackGeneration: 1 });
  const recording = playbackTrace.getSnapshot();
  assert.ok(recording.hasUnsavedSession);
  assert.ok(Object.isFrozen(recording));
  assert.equal(playbackTrace.getSnapshot(), recording);

  playbackTrace.stop();
  const stopped = playbackTrace.getSnapshot();
  assert.equal(stopped.state, 'stopped');
  assert.equal(stopped.sessionId, recording.sessionId);
  assert.equal(stopped.startedAt, recording.startedAt);
  assert.equal(stopped.eventCount, recording.eventCount);
  assert.ok(stopped.endedAt);
  playbackTrace.start({ preservePreviousIfUnsaved: true });
  assert.equal(playbackTrace.getSnapshot(), stopped);

  assert.equal((await exportPlaybackTraceReport()).canceled, true);
  assert.equal(playbackTrace.getSnapshot().hasUnsavedSession, true);
  canceled = false;
  const result = await playbackTrace.exportReport();
  assert.ok(result.savedFilePath);
  const exported = playbackTrace.getSnapshot();
  assert.equal(exported.hasUnsavedSession, false);
  assert.ok(exported.exportedAt);
  assert.equal(exported.sessionId, stopped.sessionId);
  assert.equal(exported.eventCount, stopped.eventCount);
  assert.deepEqual(exportedReports[0], exportedReports[1]);
  const [report] = exportedReports;
  assert.equal(report.exportKind, 'playback-session');
  assert.equal(report.schemaVersion, 2);
  assert.equal(report.session.sessionId, stopped.sessionId);
  assert.equal(report.session.endedAt, stopped.endedAt);
  assert.equal(report.session.events[0].event, 'playback-state');
  assert.equal(report.runtime.hardwareAccelerationEnabled, true);
  assert.equal(report.runtime.diagnosticProfileMode, 'isolated');
  assert.equal(report.runtime.gpuDisabledDiagnostic, false);
  assert.equal(report.host, null);
  assert.equal(report.client, null);
  assert.equal(JSON.stringify(report).includes('savedFilePath'), false);
});

test('records the active vinyl preference separately from observed hydration and effective rotation', (t) => {
  const activeKey = 'doremi_personalization_prefs_v1';
  const v2Key = 'doremi_personalization_v2';
  const legacyKey = 'lossless_player_personalization_v1';
  const stored = new Map([
    [activeKey, JSON.stringify({ vinylAnimation: 'off', displayName: 'PrivateName', avatarPath: localTrack.original_path })],
    [v2Key, JSON.stringify({ vinylAnimation: true })],
    [legacyKey, JSON.stringify({ vinylAnimation: true })],
  ]);
  const getItem = t.mock.fn((key: string) => stored.get(key) ?? null);
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: { getItem } },
  });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });

  playbackTrace.start({ scope: 'vinyl' });
  const beforeObservation = buildPlaybackTraceReport().runtime;
  assert.equal(beforeObservation.persistedVinylRotationPreference, false);
  assert.equal(beforeObservation.hydratedVinylRotationPreference, null);
  assert.equal(beforeObservation.effectiveVinylRotationPreference, null);
  assert.equal(beforeObservation.preferenceHydrationState, 'default-fallback');
  stored.set(activeKey, '{"vinylAnimation":true}');
  playbackTrace.recordVinylLifecycle('vinyl-state', {
    persistedVinylRotationPreference: true,
    vinylAnimationPref: true,
    vinylAnimationEnabled: false,
    reducedMotionMediaQuery: true,
    highPerformanceMode: false,
  });
  playbackTrace.recordVinylLifecycle('vinyl-unmount', { vinylMounted: false });
  playbackTrace.stop();
  const report = buildPlaybackTraceReport();
  const preferences = {
    persistedVinylRotationPreference: false,
    hydratedVinylRotationPreference: true,
    effectiveVinylRotationPreference: false,
    preferenceSource: 'localStorage-v2',
    preferenceHydrationState: 'hydrated',
    reducedMotionMediaQuery: true,
    highPerformanceMode: false,
  };
  for (const [key, value] of Object.entries(preferences)) {
    assert.equal(report.runtime[key as keyof typeof preferences], value);
    assert.equal(report.session.events[0].values[key], value);
  }
  assert.deepEqual(getItem.mock.calls.map(({ arguments: args }) => args), [[activeKey]]);
  assert.doesNotMatch(JSON.stringify(report), /PrivateName|avatarPath|displayName/);

  playbackTrace.reset();
  for (const [storedValue, coerced] of [
    [false, false], [0, false], ['false', false], ['0', false], [' OFF ', false],
    [true, true], [1, true], ['true', true], ['1', true], [' ON ', true], [2, true],
  ] as const) {
    stored.set(activeKey, JSON.stringify({ vinylAnimation: storedValue }));
    const mirror = buildPlaybackTraceReport().runtime;
    assert.equal(mirror.persistedVinylRotationPreference, coerced);
    assert.equal(mirror.preferenceSource, 'localStorage-v2');
  }
  stored.set(activeKey, '{"vinylAnimation":"unknown"}');
  assert.equal(buildPlaybackTraceReport().runtime.persistedVinylRotationPreference, null);
  stored.delete(activeKey);
  stored.delete(v2Key);
  const legacyOnly = buildPlaybackTraceReport().runtime;
  assert.equal(legacyOnly.persistedVinylRotationPreference, null);
  assert.equal(legacyOnly.preferenceSource, 'default');
  assert.equal(legacyOnly.preferenceHydrationState, 'default-fallback');
  stored.clear();
  stored.set(activeKey, '{"vinylAnimation":"PrivateTrack"');
  const invalid = buildPlaybackTraceReport().runtime;
  assert.equal(invalid.persistedVinylRotationPreference, null);
  assert.equal(invalid.preferenceSource, 'default');
  assert.equal(invalid.preferenceHydrationState, 'parse-error');
  stored.clear();
  assert.equal(buildPlaybackTraceReport().runtime.preferenceHydrationState, 'default-fallback');
  getItem.mock.mockImplementation(() => { throw new Error('PrivateName'); });
  assert.equal(buildPlaybackTraceReport().runtime.preferenceSource, 'unavailable');
});

test('allowlists preference fields and runtime profile metadata in schema v2', () => {
  const privateValue = 'C:\\Users\\PrivateName\\Music';
  playbackTrace.start();
  playbackTrace.recordVinylLifecycle('vinyl-state', {
    persistedVinylRotationPreference: privateValue,
    hydratedVinylRotationPreference: 1,
    effectiveVinylRotationPreference: privateValue,
    preferenceSource: privateValue,
    preferenceHydrationState: privateValue,
    reducedMotionMediaQuery: privateValue,
    highPerformanceMode: privateValue,
    unrelatedPreference: true,
  });
  playbackTrace.stop();
  const identity = {
    diagnosticProfileMode: privateValue,
    gpuDisabledDiagnostic: privateValue,
    allowlistedSwitches: [],
    userDataDir: privateValue,
  } as unknown as RuntimeDiagnosticsIdentity;
  const report = buildPlaybackTraceReport(null, null, null, identity);
  assert.equal(report.schemaVersion, 2);
  assert.equal(report.runtime.preferenceHydrationState, 'ssr');
  assert.equal(report.runtime.diagnosticProfileMode, null);
  assert.equal(report.runtime.gpuDisabledDiagnostic, null);
  assert.deepEqual(report.session.events[0].values, {
    persistedVinylRotationPreference: null,
    hydratedVinylRotationPreference: null,
    effectiveVinylRotationPreference: null,
    preferenceSource: 'unavailable',
    preferenceHydrationState: 'ssr',
    reducedMotionMediaQuery: null,
    highPerformanceMode: null,
  });
  assert.doesNotMatch(JSON.stringify(report), /PrivateName|userDataDir|unrelatedPreference/);

  const isolated = buildPlaybackTraceReport(null, null, null, {
    ...identity, diagnosticProfileMode: 'isolated', gpuDisabledDiagnostic: true,
  }).runtime;
  assert.equal(isolated.diagnosticProfileMode, 'isolated');
  assert.equal(isolated.gpuDisabledDiagnostic, true);
  const normal = buildPlaybackTraceReport(null, null, null, {
    ...identity, diagnosticProfileMode: 'normal', gpuDisabledDiagnostic: false,
  }).runtime;
  assert.equal(normal.diagnosticProfileMode, 'normal');
  assert.equal(normal.gpuDisabledDiagnostic, false);
});

test('canceling or saving a live snapshot leaves recording active and preserves the unsaved session', async (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const reports: ReturnType<typeof buildPlaybackTraceReport>[] = [];
  let canceled = true;
  const api: Partial<LosslessDesktopApi> = {
    exportPlaybackDiagnosticsJson: async ({ reportJson }) => {
      reports.push(JSON.parse(reportJson));
      return canceled ? { canceled } : { canceled, savedFilePath: 'C:\\Local\\report.json' };
    },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { losslessApi: api } });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });

  playbackTrace.start();
  playbackTrace.add('playback-state', { playbackIntent: true, trackGeneration: 1 });
  const recording = playbackTrace.getSnapshot();
  assert.equal(recording.state, 'recording');

  assert.deepEqual(await playbackTrace.exportReport(), { canceled: true });
  assert.equal(playbackTrace.isRecording(), true);
  assert.equal(playbackTrace.getSnapshot().hasUnsavedSession, true);
  playbackTrace.add('playback-state', { playbackIntent: true, trackGeneration: 2 });

  canceled = false;
  assert.ok((await playbackTrace.exportReport()).savedFilePath);
  assert.equal(playbackTrace.isRecording(), true);
  assert.equal(playbackTrace.getSnapshot().hasUnsavedSession, true);
  playbackTrace.add('playback-state', { playbackIntent: false, trackGeneration: 3 });

  assert.deepEqual(reports.map(({ session }) => [session.state, session.eventCount]), [
    ['recording', 1],
    ['recording', 2],
  ]);
  playbackTrace.stop();
  const stopped = playbackTrace.getSnapshot();
  assert.equal(stopped.state, 'stopped');
  assert.equal(stopped.sessionId, recording.sessionId);
  assert.equal(stopped.eventCount, 3);
  assert.equal(stopped.hasUnsavedSession, true);
  playbackTrace.start({ preservePreviousIfUnsaved: true });
  assert.equal(playbackTrace.getSnapshot(), stopped);
});

async function loadMockDiagnosticsIpc() {
  const bundled = await build({
    stdin: {
      contents: [
        "export { registerIpcHandlers } from './src/main/ipc/register-ipc';",
        "export { app, dialog, ipcMain } from 'electron';",
      ].join('\n'),
      resolveDir: process.cwd(),
    },
    bundle: true, write: false, platform: 'node', format: 'esm',
    plugins: [{
      name: 'mock-electron',
      setup(build) {
        build.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'test' }));
        build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          contents: [
            'const handlers = new Map();',
            'export const ipcMain = { handlers, handle: (channel, handler) => handlers.set(channel, handler) };',
            'export const BrowserWindow = { fromWebContents: () => null };',
            'export const dialog = {}, app = {}, shell = {};',
          ].join('\n'),
        }));
      },
    }],
  });
  return await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64')) as {
    registerIpcHandlers(options: RegisterIpcOptions): void;
    app: Pick<Electron.App, 'commandLine' | 'getVersion' | 'isPackaged' | 'isHardwareAccelerationEnabled'> & {
      getGPUFeatureStatus(): Partial<Electron.GPUFeatureStatus>;
    };
    dialog: { showSaveDialog?: () => Promise<{ canceled: boolean }> };
    ipcMain: { handlers: Map<string, (event: { sender: object }, input?: unknown) => unknown> };
  };
}

test('runtime diagnostics IPC reports observed GPU compositing and the requested disable mode independently', async () => {
  const native = await loadMockDiagnosticsIpc();
  const switches = new Set<string>();
  let compositing: string | undefined;
  let accelerationEnabled = true;
  Object.assign(native.app, {
    commandLine: { hasSwitch: (name: string) => switches.has(name) },
    getVersion: () => '1.0.0-rc.9',
    getGPUFeatureStatus: () => compositing === undefined ? {} : { gpu_compositing: compositing },
    isHardwareAccelerationEnabled: () => accelerationEnabled,
  });
  const sender = { getZoomFactor: () => 1, getBackgroundThrottling: () => true };
  const readIdentity = (gpuDisabledDiagnostic: boolean) => {
    native.registerIpcHandlers({
      databasePath: ':memory:', diagnosticProfileMode: 'isolated', gpuDisabledDiagnostic,
    } as RegisterIpcOptions);
    const handler = native.ipcMain.handlers.get(IPC_CHANNELS.APP_GET_RUNTIME_DIAGNOSTICS_IDENTITY);
    assert.ok(handler);
    return handler({ sender }) as RuntimeDiagnosticsIdentity;
  };

  for (const status of ['disabled_software', 'disabled_off', 'unavailable_software', 'unavailable_off']) {
    compositing = status;
    const identity = readIdentity(false);
    assert.equal(identity.gpuFeatureStatus.gpu_compositing, status);
    assert.equal(identity.hardwareAccelerationEnabled, false);
    assert.equal(identity.gpuDisabledDiagnostic, false);
  }
  compositing = 'enabled';
  assert.equal(readIdentity(false).hardwareAccelerationEnabled, true);
  switches.add('disable-gpu');
  const disabledBySwitch = readIdentity(false);
  assert.equal(disabledBySwitch.hardwareAccelerationEnabled, false);
  assert.equal(disabledBySwitch.gpuDisabledDiagnostic, false);
  switches.clear();
  const disabledByDiagnostic = readIdentity(true);
  assert.equal(disabledByDiagnostic.hardwareAccelerationEnabled, false);
  assert.equal(disabledByDiagnostic.gpuDisabledDiagnostic, true);
  compositing = undefined;
  accelerationEnabled = false;
  assert.equal(readIdentity(false).hardwareAccelerationEnabled, false);
});

test('canceling the native save dialog through diagnostics IPC keeps the recording unsaved', async (t) => {
  const native = await loadMockDiagnosticsIpc();
  const saveDialog = t.mock.fn(async () => ({ canceled: true }));
  native.dialog.showSaveDialog = saveDialog;
  native.registerIpcHandlers({ databasePath: ':memory:' } as RegisterIpcOptions);
  const handler = native.ipcMain.handlers.get(IPC_CHANNELS.APP_EXPORT_PLAYBACK_DIAGNOSTICS_JSON);
  assert.ok(handler);
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { losslessApi: { exportPlaybackDiagnosticsJson: (input: unknown) => handler({ sender: {} }, input) } },
  });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  playbackTrace.start();
  playbackTrace.add('playback-state', { playbackIntent: true });
  assert.equal(playbackTrace.getSnapshot().hasUnsavedSession, true);
  assert.deepEqual(await exportPlaybackTraceReport(), { canceled: true });
  assert.equal(saveDialog.mock.callCount(), 1);
  assert.equal(playbackTrace.getSnapshot().hasUnsavedSession, true);
});

test('renderer recording survives subscriber changes and actual Connect stop/disconnect actions', async (t) => {
  const engine = new AudioEngine({ createAudioElement: () => new TestAudio(), createAudioContext: null });
  t.after(() => engine.dispose());
  const store = new ConnectStore({
    queueController: engine.queueController,
    playbackActions: engine,
    getApi: () => ({
      connectStopHost: async () => ({ state: 'STOPPED' }),
      connectDisconnectClient: async () => ({ status: 'disconnected', connectionGeneration: 2 }),
    }) as LosslessDesktopApi,
  });

  playbackTrace.start();
  let settingsUpdates = 0;
  const unmountSettings = playbackTrace.subscribe(() => { settingsUpdates += 1; });
  playbackTrace.add('playback-state', { activity: 'playing' });
  const first = playbackTrace.getSnapshot();
  unmountSettings();
  assert.equal(settingsUpdates, 1);
  await store.stopHost();
  await store.disconnectClient();

  let focusUpdates = 0;
  const unmountFocus = playbackTrace.subscribe(() => { focusUpdates += 1; });
  playbackTrace.recordVinylLifecycle('vinyl-mount', { mode: 'focus' });
  playbackTrace.stop();
  unmountFocus();
  assert.ok(focusUpdates > 0);
  assert.equal(settingsUpdates, 1);
  assert.equal(playbackTrace.getSnapshot().sessionId, first.sessionId);
  assert.deepEqual(buildPlaybackTraceReport().session.events.map(({ event }) => event), [
    'playback-state', 'connect-host-stop', 'connect-client-state', 'connect-client-disconnect', 'vinyl-mount',
  ]);
});

test('only vinyl-capable active scopes run a sampler and floods preserve milestones within both quotas', (t) => {
  const timers = new Map<number, () => void>();
  let timerKey = 0;
  t.mock.method(globalThis, 'setInterval', (callback: () => void, ms: number) => {
    assert.equal(ms, 200);
    timers.set(++timerKey, callback);
    return timerKey;
  });
  t.mock.method(globalThis, 'clearInterval', (key: number) => {
    timers.delete(key);
  });
  const tick = () => {
    for (const callback of timers.values()) callback();
  };

  let angle = 0;
  const unregister = playbackTrace.registerVinylRuntimeSampler(() => ({ angle }));
  t.after(() => {
    playbackTrace.stop();
    unregister();
  });
  assert.equal(timers.size, 0);
  playbackTrace.start({ scope: 'transition' });
  assert.equal(timers.size, 0);
  playbackTrace.recordVinylLifecycle('vinyl-mount', { enabled: true });
  assert.equal(playbackTrace.getSnapshot().vinylEventCount, 0);
  playbackTrace.stop();

  playbackTrace.start({ scope: 'vinyl' });
  assert.equal(timers.size, 1);
  playbackTrace.add('T0_user_action', { action: 'play' });
  assert.equal(playbackTrace.getSnapshot().transitionEventCount, 0);
  playbackTrace.stop();
  assert.equal(timers.size, 0);

  playbackTrace.start();
  assert.equal(timers.size, 1);
  playbackTrace.add('playback-state', { trackGeneration: 1 });
  playbackTrace.add('T0_user_action', { action: 'play', trackGeneration: 1 });
  playbackTrace.add('user-observed-interruption');
  tick();
  tick();
  assert.equal(playbackTrace.getSnapshot().coalescedEventCount, 1);
  for (angle = 1; angle <= 540; angle += 1) tick();
  assert.equal(playbackTrace.getSnapshot().vinylEventCount, 512);
  for (let requestSeq = 0; requestSeq < 520; requestSeq += 1) {
    playbackTrace.add('playback-state', { requestSeq });
  }
  for (; angle < 1090; angle += 1) tick();
  const full = playbackTrace.getSnapshot();
  assert.equal(full.eventCount, 1024);
  assert.ok(full.droppedEventCount > 0);
  assert.equal(full.truncated, true);

  playbackTrace.stop();
  assert.equal(timers.size, 0);
  const session = buildPlaybackTraceReport().session;
  assert.equal(session.eventCount, full.eventCount);
  assert.equal(session.playbackEventCount, 521);
  assert.equal(session.transitionEventCount, 1);
  assert.equal(session.events[0].event, 'playback-state');
  assert.equal(session.events[1].event, 'T0_user_action');
  assert.equal(session.events[2].event, 'user-observed-interruption');
});

test('throttles high-rate subscribers and caps recording at 15 minutes without a transition timer', (t) => {
  let now = 1;
  t.mock.method(performance, 'now', () => now);
  let notifications = 0;
  const unsubscribe = playbackTrace.subscribe(() => { notifications += 1; });
  t.after(unsubscribe);
  playbackTrace.start({ scope: 'transition' });
  for (let i = 0; i < 25; i += 1) playbackTrace.add('playback-state', { requestSeq: i });
  assert.equal(notifications, 2);
  now += 200;
  playbackTrace.add('playback-state', { requestSeq: 26 });
  assert.equal(notifications, 3);
  now += 15 * 60_000;
  const expired = playbackTrace.getSnapshot();
  assert.equal(expired.state, 'stopped');
  assert.equal(expired.elapsedMs, 15 * 60_000);
  assert.equal(expired.warningCode, 'SESSION_TIME_LIMIT');
  assert.equal(expired.eventCount, 26);
});

test('AudioEngine emits a generation-scoped timeline and preserves only diagnostic playback fields', async (t) => {
  const audio = new TestAudio();
  const engine = new AudioEngine({
    createAudioElement: () => audio,
    createAudioContext: null,
    verifyTrack: async (trackId) => ({ trackId, exists: true, status: 'available' }),
  });
  t.after(() => engine.dispose());
  engine.syncTrackCatalog([localTrack]);
  playbackTrace.start({ scope: 'transition' });
  await engine.play(localTrack.id);
  audio.dispatchEvent(new Event('timeupdate'));
  const eventsBeforeAdvance = buildPlaybackTraceReport().session.events;
  assert.equal(eventsBeforeAdvance.some(({ event }) => event === 'T12_time_advancing'), false);

  audio.currentTime = 0.35;
  audio.dispatchEvent(new Event('timeupdate'));
  audio.currentTime = 0.7;
  audio.dispatchEvent(new Event('timeupdate'));
  playbackTrace.stop();

  const { events } = buildPlaybackTraceReport().session;
  const milestones = events.filter(({ category }) => category === 'transition');
  assert.deepEqual(milestones.map(({ event }) => event), [
    'T0_user_action', 'T1_playback_intent', 'T2_queue_selection', 'T3_prev_source_cancelled',
    'T4_source_resolved', 'T10_media_ready', 'T11_playing_event', 'T12_time_advancing',
  ]);
  assert.equal(milestones[0].values.action, 'play');
  assert.equal(milestones.at(-1)?.values.mediaCurrentTime, 0.35);
  let elapsed = 0;
  for (const { values } of milestones) {
    assert.equal(values.trackGeneration, 1);
    assert.equal(values.requestSeq, 1);
    assert.ok(typeof values.transitionElapsedMs === 'number' && values.transitionElapsedMs >= elapsed);
    elapsed = values.transitionElapsedMs;
  }
  const playing = events.find(({ event, values }) => event === 'playback-state' && values.actualMediaPlaying);
  assert.equal(playing?.values.activity, 'playing');
  assert.equal(playing?.values.playbackIntent, true);
  assert.equal(playing?.values.mediaPaused, false);
  assert.equal(playing?.values.mediaSeeking, false);
  assert.equal(playing?.values.mediaReadyState, 4);
  assert.equal(playing?.values.mediaDuration, 240);
  assert.equal(playing?.values.playbackRate, 1);
  assert.equal(playing?.values.bufferingState, 'playing');
  assert.equal(playing?.values.sourceType, 'local');
  assert.equal(playing?.values.codec, 'flac');
  assert.doesNotMatch(JSON.stringify(events), /Private(Name|Track|Artist|Album)/);
});

test('redacts accidental sensitive strings in events and connection snapshots', () => {
  const path = 'C:\\Users\\PrivateName\\Music\\PrivateTrack.flac';
  const url = 'https://10.0.0.12:8443/music?token=raw-token';
  playbackTrace.start();
  playbackTrace.add('playback-state', {
    codec: path, sourceType: url, correlationId: '10.0.0.12', activity: 'PrivateArtist',
    token: 'raw-token', endpoint: url, filePath: path, lyrics: 'PrivateLyrics', pairingCode: '314159',
    privateKey: 'PRIVATE_KEY', trackTitle: 'PrivateTrack', mediaReadyState: 4,
  });
  playbackTrace.add(url, { activity: 'playing' });
  const timestamp = new Date().toISOString();
  playbackTrace.stop();

  const host = {
    hostState: 'ACTIVE', endpoint: url, displayName: 'PrivateDevice',
    recentStreamTraces: [{
      timestamp, correlationId: 'cl-123abc-1', errorCode: 'PRIVATE_TOKEN',
      rangeHeader: 'bytes=0-255', transport: 'lan-direct', bytesSent: 256,
    }],
  } as unknown as ConnectDiagnosticsSnapshot;
  const client = {
    status: 'connected', lastErrorCode: 'PRIVATE_TOKEN', activeTransport: url,
    remoteBuffer: { managedBytes: 256, policyState: path, deviceName: 'PrivateDevice' },
    recentTraces: [{ timestamp, correlationId: url, rangeHeader: path, kind: 'audio' }],
  } as unknown as ClientDiagnosticsSnapshot;
  const report = buildPlaybackTraceReport(host, client);
  assert.equal(report.session.eventCount, 1);
  assert.equal(report.session.events[0].values.mediaReadyState, 4);
  assert.equal(report.host?.streams[0]?.correlationId, 'cl-123abc-1');
  assert.equal(report.host?.streams[0]?.range, 'bytes=0-255');
  assert.equal(report.client?.buffer?.managedBytes, 256);
  assert.doesNotMatch(JSON.stringify(report), /Private|10\.0\.0\.12|https:\/\/|raw-token|314159|PRIVATE_(?:KEY|TOKEN)/);
});
