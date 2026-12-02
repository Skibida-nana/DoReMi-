import type { ClientDiagnosticsSnapshot, ConnectDiagnosticsSnapshot } from '../../../shared/types/connect';
import {
  DIAGNOSTICS_CHROMIUM_SWITCHES,
  type ExportPlaybackDiagnosticsResult,
  type PlaybackDiagnosticRecorderState,
  type PlaybackDiagnosticScope,
  type RuntimeDiagnosticsIdentity,
  type VinylPreferenceHydrationState,
  type VinylPreferenceSource,
} from '../../../shared/types/diagnostics';

export type TraceValue = string | number | boolean | null | string[] | number[][];
export type PlaybackTraceCategory = 'lifecycle' | 'playback' | 'vinyl' | 'transition' | 'network' | 'user';

interface TraceEvent {
  utc: string;
  elapsedMs: number;
  event: string;
  category: PlaybackTraceCategory;
  values: Record<string, TraceValue>;
}

export interface PlaybackTraceStatusSnapshot {
  readonly state: PlaybackDiagnosticRecorderState;
  readonly scope: PlaybackDiagnosticScope;
  readonly sessionId: string | null;
  readonly startedAt: string | null;
  readonly endedAt: string | null;
  readonly exportedAt: string | null;
  readonly hasUnsavedSession: boolean;
  readonly elapsedMs: number;
  readonly eventCount: number;
  readonly playbackEventCount: number;
  readonly vinylEventCount: number;
  readonly transitionEventCount: number;
  readonly droppedEventCount: number;
  readonly coalescedEventCount: number;
  readonly truncated: boolean;
  readonly warningCode: 'SESSION_TIME_LIMIT' | 'EVENT_LIMIT' | null;
}

const MAX_EVENTS = 1024;
const MAX_VINYL_SAMPLES = 512;
const MAX_SESSION_MS = 15 * 60_000;
const SAMPLE_INTERVAL_MS = 200;

const transitions = [
  'T0_user_action', 'T1_playback_intent', 'T2_queue_selection', 'T3_prev_source_cancelled',
  'T4_source_resolved', 'T10_media_ready', 'T11_playing_event', 'T12_time_advancing',
] as const;

const eventCategories = new Map<string, PlaybackTraceCategory>();
for (const [category, names] of Object.entries({
  lifecycle: ['session-start', 'session-stop'],
  playback: [
    'playback-state', 'track-request', 'track-resolved', 'stop', 'transport-action', 'natural-end',
    'natural-next', 'auto-continue-blocked', 'loadedmetadata', 'canplay', 'playing', 'waiting',
    'stalled', 'seeking', 'seeked', 'pause', 'ended', 'error', 'timeupdate',
  ],
  vinyl: ['vinyl-mount', 'vinyl-unmount', 'vinyl-state', 'vinyl-sample'],
  transition: transitions,
  network: ['connect-host-stop', 'connect-client-disconnect', 'connect-client-state'],
  user: ['user-observed-interruption'],
}) as [PlaybackTraceCategory, readonly string[]][]) {
  for (const name of names) eventCategories.set(name, category);
}

const activities = ['idle', 'starting', 'loading', 'playing', 'paused', 'buffering', 'seeking', 'recovering', 'ended', 'stopped', 'error'];
const sources = ['local', 'remote', 'lan', 'lan-direct', 'remote-https', 'unknown'];
const codecs = ['flac', 'alac', 'wav', 'wave', 'aiff', 'aif', 'aac', 'm4a', 'mp3', 'ogg', 'opus', 'ape', 'dsd', 'dsf', 'dff', 'wma', 'mp4', 'vorbis', 'pcm'];
const qualityPresets = ['high', 'balanced', 'power-saver', 'high-quality', 'performance', 'quality'];
const visibilityStates = ['visible', 'hidden', 'prerender'];
const clientStates = ['disconnected', 'connecting', 'connected', 'reconnecting', 'error'];
const hostStates = ['STARTING', 'STANDBY', 'ACTIVE', 'STOPPING', 'STOPPED', 'ERROR'];
const animationNames = ['none', 'spin', 'vinyl-spin', 'vinylSpin', 'vinyl-rotate', 'vinylRotate', 'doremi-vinyl-spin', 'lp-vinyl-spin', 'lp-vinyl-rotate'];
const suppressionChoices = [
  'os-prefers-reduced-motion', 'pref-reduced-motion', 'pref-vinyl-animation-off', 'window-app-hidden',
  'reduced-motion', 'disabled-or-hidden', 'disc-swap', 'disc-swap-phase', 'storyboard', 'media-not-playing',
  ...activities.map((value) => 'activity-' + value),
];
const eventEnums = {
  action: ['play', 'playFromContext', 'next', 'previous', 'natural-end', 'retry', 'repeat', 'queued-entry', 'auto-continue'],
  activity: activities,
  engineStatus: activities,
  stateBeforeEvent: activities,
  bufferingState: activities,
  sourceType: sources,
  codec: codecs,
  status: [...clientStates, ...hostStates],
  transport: sources,
  origin: ['library', 'album', 'artist', 'playlist', 'favorites', 'liked', 'folder', 'search', 'queue', 'remote', 'manual', 'auto-continue'],
  reason: ['user-stop', 'sleep-timer', 'stop-or-sleep', 'intent-changed', 'no-candidates', 'preference-repeat-or-error', 'SESSION_TIME_LIMIT'],
  repeat: ['off', 'none', 'one', 'all', 'once', 'twice', 'count'],
  scope: ['vinyl', 'transition', 'combined'],
  trigger: ['loadedmetadata', 'canplay', 'playing', 'timeupdate'],
  phase: ['idle', 'tonearm-lift', 'disc-lift', 'disc-exit', 'empty-platter', 'disc-enter', 'disc-settle', 'tonearm-drop'],
  suppression: suppressionChoices,
  qualityPreset: qualityPresets,
  animation: animationNames,
  animationName: animationNames,
  animationPlayState: ['running', 'paused'],
  playState: ['running', 'paused'],
  display: ['none', 'block', 'flex', 'inline', 'inline-block', 'inline-flex', 'grid', 'contents'],
  visibility: ['visible', 'hidden', 'collapse'],
  documentVisibilityState: visibilityStates,
  mode: ['standard', 'focus', 'focus-vinyl', 'storyboard'],
  preferenceSource: ['localStorage-v2', 'localStorage-legacy', 'default', 'unavailable'] satisfies VinylPreferenceSource[],
  preferenceHydrationState: ['hydrated', 'default-fallback', 'parse-error', 'ssr'] satisfies VinylPreferenceHydrationState[],
};

const numericFields = [
  'generation', 'nextGeneration', 'trackGeneration', 'requestSeq', 'mediaReadyState', 'mediaCurrentTime',
  'mediaDuration', 'playbackRate', 'position', 'bufferedAheadSeconds', 'readyState', 'networkState',
  'startupMs', 'rebufferMs', 'mediaError', 'transitionElapsedMs', 'queueLength', 'candidates',
  'connectionGeneration', 'opacity', 'angle', 'rotationDeg', 'currentTimeSec', 'durationSec',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'width', 'height',
  'vinylComponentIdentity', 'vinylMountCount', 'vinylUnmountCount', 'vinylRenderCount',
  'animationCurrentTime', 'animationPlaybackRate', 'stageScale', 'discDiameterPx', 'electronZoomFactor',
];
const booleanFields = [
  'automatic', 'remote', 'mediaPaused', 'mediaSeeking', 'mediaEnded', 'explicitStop', 'intendsToPlay',
  'mediaRunningBeforeEvent', 'playbackIntent', 'actualMediaPlaying', 'autoContinue', 'autoNext',
  'enabled', 'playing', 'tonearmOnGroove', 'reducedMotion', 'shouldSpin', 'isPlaying', 'rotorPresent',
  'appHidden', 'vinylAnimationEnabled', 'prefersReducedMotionMedia', 'suppressResumeTransitions',
  'vinylMounted', 'rotationRequested', 'rotationAllowed', 'animationPending', 'reducedMotionMediaQuery',
  'highPerformanceMode', 'vinylAnimationPref', 'reducedMotionPref', 'backgroundEffectsPref', 'dynamicAlbumColorsPref',
  'persistedVinylRotationPreference', 'hydratedVinylRotationPreference', 'effectiveVinylRotationPreference',
];

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const bool = (value: unknown): boolean | null => typeof value === 'boolean' ? value : null;
const enumValue = <T extends string>(value: unknown, choices: readonly T[]): T | null =>
  typeof value === 'string' && choices.includes(value as T) ? value as T : null;
const matching = (value: unknown, pattern: RegExp): string | null =>
  typeof value === 'string' && value.length <= 192 && pattern.test(value) ? value : null;
const correlation = (value: unknown) => matching(value, /^cl-[0-9a-z]{6,12}-[0-9a-z]{1,10}$/);
const range = (value: unknown) => matching(value, /^bytes=\d{0,17}-\d{0,17}$/);

function redactValues(values: Record<string, TraceValue>): Record<string, TraceValue> {
  const clean: Record<string, TraceValue> = {};
  for (const [key, choices] of Object.entries(eventEnums)) {
    if (Object.hasOwn(values, key)) clean[key] = enumValue(values[key], choices);
  }
  for (const key of numericFields) {
    if (Object.hasOwn(values, key)) clean[key] = finite(values[key]);
  }
  for (const key of booleanFields) {
    if (Object.hasOwn(values, key)) clean[key] = bool(values[key]);
  }
  for (const key of ['duration', 'animationDuration', 'animationDelay']) {
    if (Object.hasOwn(values, key)) clean[key] = matching(values[key], /^-?\d{1,6}(?:\.\d{1,8})?m?s$/);
  }
  if (Object.hasOwn(values, 'animationIterationCount')) {
    clean.animationIterationCount = matching(values.animationIterationCount, /^(?:infinite|\d{1,6}(?:\.\d{1,4})?)$/);
  }
  for (const key of ['transform', 'computedTransform']) {
    if (Object.hasOwn(values, key)) {
      clean[key] = matching(values[key], /^(?:none|matrix(?:3d)?\([-+\d.eE ,]+\)|rotate\([-+\d.]+deg\))$/);
    }
  }
  if (Array.isArray(values.rotationSuppressionReasons)) {
    clean.rotationSuppressionReasons = values.rotationSuppressionReasons
      .slice(0, 12)
      .map((item) => enumValue(item, suppressionChoices))
      .filter((item): item is string => item !== null);
  }
  if (Object.hasOwn(values, 'correlationId')) clean.correlationId = correlation(values.correlationId);
  if (Array.isArray(values.buffered)) {
    clean.buffered = (values.buffered as unknown[]).slice(0, 16).filter(
      (entry): entry is number[] => Array.isArray(entry) && entry.length === 2 && entry.every((value) => finite(value) !== null),
    ).map((entry) => [...entry]);
  }
  return clean;
}

const activeVinylPreferenceKey = 'doremi_personalization_prefs_v1';
const vinylPreferenceKeys = [
  [activeVinylPreferenceKey, 'localStorage-v2'],
] as const;

// Match ui-store.ts coercion while keeping absent or unrecognized storage values unknown.
function coercePrefBool(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'false' || normalized === '0' || normalized === 'off') return false;
    if (normalized === 'true' || normalized === '1' || normalized === 'on') return true;
  }
  return null;
}

function readPersistedVinylPreference(): {
  persistedVinylRotationPreference: boolean | null;
  preferenceSource: VinylPreferenceSource;
  preferenceHydrationState: Exclude<VinylPreferenceHydrationState, 'hydrated'>;
} {
  if (typeof window === 'undefined') {
    return {
      persistedVinylRotationPreference: null, preferenceSource: 'unavailable', preferenceHydrationState: 'ssr',
    };
  }
  let parseError = false;
  try {
    for (const [key, source] of vinylPreferenceKeys) {
      const raw = window.localStorage.getItem(key);
      if (raw === null) continue;
      try {
        const stored: unknown = JSON.parse(raw);
        if (stored && typeof stored === 'object' && 'vinylAnimation' in stored && Object.hasOwn(stored, 'vinylAnimation')) {
          const preference = coercePrefBool(stored.vinylAnimation);
          if (preference !== null) {
            return {
              persistedVinylRotationPreference: preference,
              preferenceSource: source,
              preferenceHydrationState: 'default-fallback',
            };
          }
        }
      } catch {
        parseError = true;
      }
      if (key === activeVinylPreferenceKey) break;
    }
  } catch {
    return {
      persistedVinylRotationPreference: null, preferenceSource: 'unavailable', preferenceHydrationState: 'default-fallback',
    };
  }
  return {
    persistedVinylRotationPreference: null,
    preferenceSource: 'default',
    preferenceHydrationState: parseError ? 'parse-error' : 'default-fallback',
  };
}

function captureRendererEnvironment() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const root = document.documentElement.dataset;
  return {
    devicePixelRatio: finite(window.devicePixelRatio),
    innerWidth: finite(window.innerWidth),
    innerHeight: finite(window.innerHeight),
    documentVisibilityState: enumValue(document.visibilityState, visibilityStates),
    prefersReducedMotionMedia: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? null,
    appHiddenDataset: enumValue(root.appHidden, ['true', 'false', '0', '1']),
    qualityDataset: enumValue(root.quality ?? root.uiQuality ?? root.uiQualityPreset, qualityPresets),
    themeDataset: enumValue(root.theme, ['system', 'light', 'dark', 'custom', 'midnight', 'default']),
  };
}

type VinylRuntimeSampler = () => Record<string, TraceValue> | null;
type StartOptions = { scope?: PlaybackDiagnosticScope; preservePreviousIfUnsaved?: boolean };
type StopReason = 'SESSION_TIME_LIMIT' | null;

let state: PlaybackDiagnosticRecorderState = 'idle';
let scope: PlaybackDiagnosticScope = 'combined';
let sessionId: string | null = null;
let startedAt: string | null = null;
let startedPerfMs = 0;
let endedAt: string | null = null;
let exportedAt: string | null = null;
let stoppedElapsedMs = 0;
let droppedEventCount = 0;
let coalescedEventCount = 0;
let warningCode: PlaybackTraceStatusSnapshot['warningCode'] = null;
let rendererEnvironment: ReturnType<typeof captureRendererEnvironment> = null;
let persistedVinylPreference: ReturnType<typeof readPersistedVinylPreference> | null = null;
const vinylRuntimeFields = [
  ['hydratedVinylRotationPreference', 'vinylAnimationPref'],
  ['effectiveVinylRotationPreference', 'vinylAnimationEnabled'],
  ['reducedMotionMediaQuery', 'prefersReducedMotionMedia'],
  ['highPerformanceMode', 'highPerformanceMode'],
] as const;
let observedVinylPreferences: Partial<Record<(typeof vinylRuntimeFields)[number][0], boolean | null>> = {};
let nextEventKey = 0;
let lastEvent: TraceEvent | null = null;
let snapshot: PlaybackTraceStatusSnapshot;
let snapshotDirty = true;
let lastNotificationMs = -Infinity;
let sampler: VinylRuntimeSampler | null = null;
let samplerTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();
// Insertion order is the ring's FIFO order. The sample index gives milestones priority on eviction.
const events = new Map<number, TraceEvent>();
const vinylSamples = new Set<number>();
const counts = { playback: 0, vinyl: 0, transition: 0 };

function elapsedMs(now: number) {
  return state === 'recording' ? Math.min(MAX_SESSION_MS, Math.round(now - startedPerfMs)) : stoppedElapsedMs;
}

function getSnapshot(): PlaybackTraceStatusSnapshot {
  const now = performance.now();
  if (state === 'recording' && now - startedPerfMs >= MAX_SESSION_MS) {
    stop('SESSION_TIME_LIMIT', now, true);
  }
  if (!snapshotDirty) return snapshot;
  snapshot = Object.freeze({
    state, scope, sessionId, startedAt, endedAt, exportedAt,
    hasUnsavedSession: sessionId !== null && events.size > 0 && exportedAt === null,
    elapsedMs: elapsedMs(now),
    eventCount: events.size,
    playbackEventCount: counts.playback,
    vinylEventCount: counts.vinyl,
    transitionEventCount: counts.transition,
    droppedEventCount, coalescedEventCount,
    truncated: warningCode !== null,
    warningCode,
  });
  snapshotDirty = false;
  return snapshot;
}

function publish(now: number, immediate = false) {
  snapshotDirty = true;
  if (!immediate && now - lastNotificationMs < SAMPLE_INTERVAL_MS) return;
  lastNotificationMs = now;
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Subscribers must not interrupt playback or other diagnostics consumers.
    }
  }
}

function refreshSampler() {
  const shouldSample = state === 'recording' && scope !== 'transition' && sampler !== null;
  if (!shouldSample && samplerTimer !== null) {
    clearInterval(samplerTimer);
    samplerTimer = null;
  }
  if (shouldSample && samplerTimer === null) {
    samplerTimer = setInterval(() => {
      if (!isRecording()) return;
      let values: ReturnType<VinylRuntimeSampler> = null;
      try {
        values = sampler?.() ?? null;
      } catch {
        // A sampler can race with a component unmount.
      }
      if (values) playbackTrace.add('vinyl-sample', values, 'vinyl');
    }, SAMPLE_INTERVAL_MS);
  }
}

function evict(key: number) {
  const entry = events.get(key)!;
  if (entry.category in counts) counts[entry.category as keyof typeof counts] -= 1;
  events.delete(key);
  vinylSamples.delete(key);
  droppedEventCount += 1;
  warningCode ??= 'EVENT_LIMIT';
}

function append(event: string, values: Record<string, TraceValue>, category: PlaybackTraceCategory, now: number) {
  const clean = redactValues(values);
  if (category === 'vinyl') {
    for (const [key, alias] of vinylRuntimeFields) {
      if (!Object.hasOwn(clean, key) && !Object.hasOwn(clean, alias)) continue;
      const value = bool(Object.hasOwn(clean, key) ? clean[key] : clean[alias]);
      clean[key] = value;
      observedVinylPreferences[key] = value;
    }
    if (persistedVinylPreference) {
      Object.assign(clean, persistedVinylPreference);
      if (typeof observedVinylPreferences.hydratedVinylRotationPreference === 'boolean') {
        clean.preferenceHydrationState = 'hydrated';
      }
    }
  }
  const isSample = event === 'vinyl-sample';
  if (isSample && lastEvent?.event === event && JSON.stringify(lastEvent.values) === JSON.stringify(clean)) {
    coalescedEventCount += 1;
    return;
  }

  if (isSample && vinylSamples.size >= MAX_VINYL_SAMPLES) {
    evict(vinylSamples.values().next().value!);
  }
  if (events.size >= MAX_EVENTS) {
    const sampleKey = vinylSamples.values().next().value;
    if (isSample && sampleKey === undefined) {
      droppedEventCount += 1;
      warningCode ??= 'EVENT_LIMIT';
      return;
    }
    evict(sampleKey ?? events.keys().next().value!);
  }
  const entry = { utc: new Date().toISOString(), elapsedMs: elapsedMs(now), event, category, values: clean };
  const key = nextEventKey++;
  events.set(key, entry);
  lastEvent = entry;
  if (isSample) vinylSamples.add(key);
  if (category in counts) counts[category as keyof typeof counts] += 1;
}

function stop(reason: StopReason = null, now = performance.now(), fromSnapshot = false) {
  if (state !== 'recording') return;
  if (reason) warningCode = reason;
  stoppedElapsedMs = elapsedMs(now);
  state = 'stopped';
  endedAt = reason && startedAt
    ? new Date(Date.parse(startedAt) + MAX_SESSION_MS).toISOString()
    : new Date().toISOString();
  refreshSampler();
  if (fromSnapshot) {
    // A React snapshot read can discover expiry in a scope with no timer.
    snapshotDirty = true;
    const stoppedSession = sessionId;
    queueMicrotask(() => {
      if (state === 'stopped' && sessionId === stoppedSession) publish(now, true);
    });
  } else {
    publish(now, true);
  }
}

function isRecording() {
  if (state === 'recording' && performance.now() - startedPerfMs >= MAX_SESSION_MS) {
    stop('SESSION_TIME_LIMIT');
  }
  return state === 'recording';
}

function clearSession() {
  state = 'idle';
  scope = 'combined';
  sessionId = startedAt = endedAt = exportedAt = null;
  startedPerfMs = stoppedElapsedMs = droppedEventCount = coalescedEventCount = nextEventKey = 0;
  warningCode = lastEvent = rendererEnvironment = null;
  persistedVinylPreference = null;
  observedVinylPreferences = {};
  events.clear();
  vinylSamples.clear();
  counts.playback = counts.vinyl = counts.transition = 0;
  lastNotificationMs = -Infinity;
  refreshSampler();
}

export const playbackTrace = {
  start(options: StartOptions = {}): void {
    if (options.preservePreviousIfUnsaved && getSnapshot().hasUnsavedSession) return;
    clearSession();
    state = 'recording';
    scope = options.scope ?? 'combined';
    sessionId = crypto.randomUUID();
    startedAt = new Date().toISOString();
    startedPerfMs = performance.now();
    rendererEnvironment = captureRendererEnvironment();
    persistedVinylPreference = readPersistedVinylPreference();
    refreshSampler();
    publish(startedPerfMs, true);
    lastNotificationMs = -Infinity;
  },
  stop(): void {
    if (isRecording()) stop();
  },
  isRecording,
  getSnapshot,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  add(event: string, values: Record<string, TraceValue> = {}, category?: PlaybackTraceCategory): void {
    if (!isRecording()) return;
    const knownCategory = eventCategories.get(event);
    // Unknown event labels may contain user data. Only named diagnostics can enter the report.
    if (!knownCategory || (category && category !== knownCategory)) return;
    if (scope === 'transition' && knownCategory === 'vinyl') return;
    if (scope === 'vinyl' && (knownCategory === 'transition' || knownCategory === 'network')) return;
    const now = performance.now();
    append(event, values, knownCategory, now);
    publish(now);
  },
  reset(): void {
    clearSession();
    publish(performance.now(), true);
  },
  dispose(): void {
    listeners.clear();
    sampler = null;
    clearSession();
    snapshotDirty = true;
    if (typeof window !== 'undefined') window.removeEventListener('beforeunload', playbackTrace.dispose);
  },
  registerVinylRuntimeSampler(next: VinylRuntimeSampler | null): () => void {
    // Wrap each registration so a stale cleanup cannot remove a newer registration.
    const registration = next ? () => next() : null;
    sampler = registration;
    refreshSampler();
    return () => {
      if (sampler !== registration) return;
      sampler = null;
      refreshSampler();
    };
  },
  recordVinylLifecycle(
    event: 'vinyl-mount' | 'vinyl-unmount' | 'vinyl-state',
    values: Record<string, TraceValue>,
  ): void {
    playbackTrace.add(event, values, 'vinyl');
  },
  markExported(): void {
    if (sessionId === null) return;
    exportedAt = new Date().toISOString();
    publish(performance.now(), true);
  },
  exportReport: exportPlaybackTraceReport,
};

if (typeof window !== 'undefined') window.addEventListener('beforeunload', playbackTrace.dispose);

declare const __DOREMI_TRACE_BUILD__: {
  buildId: string | null;
  sourceRevision: string | null;
  runtimeMode: string;
};

const errorCodes = [
  'ERR_REMOTE_ACCESS_REVOKED', 'ERR_REMOTE_AUTH_FAILED', 'ERR_REMOTE_STREAM_INTERRUPTED',
  'ACCESS_REVOKED', 'AUTH_FAILED', 'AUTHORIZATION_REQUIRED', 'HOST_IDENTITY_MISMATCH',
  'SECURITY_BLOCKED', 'HOST_UNAVAILABLE', 'NETWORK_UNAVAILABLE', 'ETIMEDOUT', 'ECONNRESET',
  'ECONNREFUSED', 'ABORT_ERR', 'RANGE_NOT_SATISFIABLE', 'STREAM_LIMIT_REACHED',
];
const gpuStatusKeys = [
  '2d_canvas', 'canvas_oop_rasterization', 'direct_rendering_display_compositor', 'gpu_compositing',
  'multiple_raster_threads', 'opengl', 'rasterization', 'raw_draw', 'skia_graphite',
  'trees_in_viz', 'video_decode', 'video_encode', 'vulkan', 'webgl', 'webgl2', 'webgpu', 'webnn',
];
const utcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

export function buildPlaybackTraceReport(
  host: ConnectDiagnosticsSnapshot | null = null,
  client: ClientDiagnosticsSnapshot | null = null,
  blockerActive: boolean | null = null,
  runtimeIdentity: RuntimeDiagnosticsIdentity | null = null,
) {
  isRecording();
  const current = getSnapshot();
  const vinylPreference = persistedVinylPreference ?? readPersistedVinylPreference();
  const recent = <T extends { timestamp: string }>(traces: readonly T[]) =>
    traces.filter(({ timestamp }) => matching(timestamp, utcTimestamp) !== null &&
      (!current.startedAt || (timestamp >= current.startedAt && (!current.endedAt || timestamp <= current.endedAt))));
  const compiled = typeof __DOREMI_TRACE_BUILD__ === 'undefined' ? null : __DOREMI_TRACE_BUILD__;
  const build = {
    appVersion: matching(runtimeIdentity?.appVersion, /^\d+\.\d+\.\d+(?:-[0-9a-z]+(?:[.-][0-9a-z]+)*)?$/i) ?? '1.0.0-rc.9',
    buildId: matching(runtimeIdentity?.buildId ?? compiled?.buildId, /^[0-9a-z][0-9a-z._-]{0,95}$/i),
    sourceRevision: matching(runtimeIdentity?.sourceRevision ?? compiled?.sourceRevision, /^[0-9a-f]{7,64}(?:-dirty)?$/i),
    runtimeMode: enumValue(compiled?.runtimeMode ?? runtimeIdentity?.runtimeMode, ['development', 'dev', 'packaged', 'production', 'preview', 'test', 'windows-candidate']),
  };
  const buffer = client?.remoteBuffer;
  return {
    schemaVersion: 2,
    exportKind: current.sessionId ? 'playback-session' as const : 'connection-snapshot-only' as const,
    build,
    runtime: {
      electronVersion: matching(runtimeIdentity?.electronVersion, /^\d+\.\d+\.\d+(?:-[0-9a-z.]+)?$/i),
      chromeVersion: matching(runtimeIdentity?.chromeVersion, /^\d+\.\d+\.\d+\.\d+$/),
      osPlatform: enumValue(runtimeIdentity?.osPlatform, ['win32', 'darwin', 'linux']),
      osRelease: matching(runtimeIdentity?.osRelease, /^\d+(?:\.\d+){1,4}(?:-[0-9a-z.-]+)?$/i),
      electronZoomFactor: finite(runtimeIdentity?.electronZoomFactor),
      hardwareAccelerationEnabled: bool(runtimeIdentity?.hardwareAccelerationEnabled),
      diagnosticProfileMode: enumValue(runtimeIdentity?.diagnosticProfileMode, ['normal', 'isolated']),
      gpuDisabledDiagnostic: bool(runtimeIdentity?.gpuDisabledDiagnostic),
      gpuFeatureStatus: Object.fromEntries(gpuStatusKeys.flatMap((key) => {
        const status = matching(runtimeIdentity?.gpuFeatureStatus?.[key], /^(?:enabled|disabled|unavailable)(?:_[a-z]+){0,4}$/);
        return status === null ? [] : [[key, status]];
      })),
      backgroundThrottlingDisabled: bool(runtimeIdentity?.backgroundThrottlingDisabled),
      allowlistedSwitches: DIAGNOSTICS_CHROMIUM_SWITCHES.filter((name) => runtimeIdentity?.allowlistedSwitches.includes(name)),
      renderer: rendererEnvironment ? { ...rendererEnvironment } : null,
      ...vinylPreference,
      preferenceHydrationState: typeof observedVinylPreferences.hydratedVinylRotationPreference === 'boolean'
        ? 'hydrated'
        : vinylPreference.preferenceHydrationState,
      hydratedVinylRotationPreference: observedVinylPreferences.hydratedVinylRotationPreference ?? null,
      effectiveVinylRotationPreference: observedVinylPreferences.effectiveVinylRotationPreference ?? null,
      reducedMotionMediaQuery: Object.hasOwn(observedVinylPreferences, 'reducedMotionMediaQuery')
        ? observedVinylPreferences.reducedMotionMediaQuery ?? null
        : rendererEnvironment?.prefersReducedMotionMedia ?? null,
      highPerformanceMode: observedVinylPreferences.highPerformanceMode ?? null,
    },
    session: {
      sessionId: current.sessionId, scope: current.scope, state: current.state, startedAt: current.startedAt,
      endedAt: current.endedAt, durationMs: elapsedMs(performance.now()), eventCount: current.eventCount,
      playbackEventCount: current.playbackEventCount, vinylEventCount: current.vinylEventCount,
      transitionEventCount: current.transitionEventCount, droppedEventCount: current.droppedEventCount,
      coalescedEventCount: current.coalescedEventCount, truncated: current.truncated,
      events: [...events.values()].map((entry): TraceEvent => ({
        ...entry,
        values: {
          ...entry.values,
          ...(Array.isArray(entry.values.buffered) &&
            entry.values.buffered.every((pair): pair is number[] => Array.isArray(pair)) && {
              buffered: entry.values.buffered.map((pair) => [...pair]),
            }),
        },
      })),
    },
    host: host ? {
      state: enumValue(host.hostState, hostStates),
      remoteState: enumValue(host.remoteState, [...hostStates, 'DISABLED', 'CHECKING_PROVIDER', 'STARTING_GATEWAY', 'STARTING_TUNNEL', 'VERIFYING_ENDPOINT', 'READY', 'DEGRADED']),
      blockerActive: bool(blockerActive),
      streams: recent(host.recentStreamTraces).map((trace) => ({
        utc: trace.timestamp, correlationId: correlation(trace.correlationId),
        transport: enumValue(trace.transport, sources),
        intent: enumValue(trace.intent, ['foreground', 'prefetch', 'speculative', 'playback', 'warmup']),
        admission: enumValue(trace.admission, ['admitted', 'denied', 'deferred', 'preempted', 'foreground', 'prefetch', 'speculative']),
        range: range(trace.rangeHeader), status: finite(trace.statusCode), bytes: finite(trace.bytesSent),
        durationMs: finite(trace.durationMs), firstByteMs: finite(trace.firstByteMs),
        error: enumValue(trace.errorCode, errorCodes),
      })),
    } : null,
    client: client ? {
      status: enumValue(client.status, clientStates),
      transport: enumValue(client.activeTransport, sources),
      error: enumValue(client.lastErrorCode, errorCodes),
      generation: finite(client.smartConnection?.connectionGeneration),
      recovery: enumValue(client.smartConnection?.failureCategory, [
        'none', 'network', 'transport', 'auth', 'security', 'server', 'unknown',
        ...errorCodes,
      ]),
      retries: finite(client.smartConnection?.retryCount),
      buffer: buffer ? {
        managedBytes: finite(buffer.managedBytes), reservedBytes: finite(buffer.reservedBytes),
        peakManagedBytes: finite(buffer.peakManagedBytes), peakReservedBytes: finite(buffer.peakReservedBytes),
        cacheHitCount: finite(buffer.cacheHitCount), cacheMissCount: finite(buffer.cacheMissCount),
        reusedBytes: finite(buffer.reusedBytes), duplicateDownloadedBytes: finite(buffer.duplicateDownloadedBytes),
        networkSamples: finite(buffer.networkSamples), estimatedThroughputBps: finite(buffer.estimatedThroughputBps),
        estimatedFirstByteMs: finite(buffer.estimatedFirstByteMs), networkHeadroom: bool(buffer.networkHeadroom),
        policyState: matching(buffer.policyState, /^[A-Z0-9_-]{2,64}$/i),
      } : null,
      speculativeRequests: finite(client.warmupRequests ??
        (client as { speculativeRequests?: number }).speculativeRequests) ?? 0,
      artwork: {
        requests: finite(client.artworkRequestsTotal), inflightDedupHits: finite(client.artworkInflightDedupHits),
        cacheHits: finite(client.artworkCacheHits), bytesSaved: finite(client.artworkBytesSaved),
      },
      warmup: {
        requests: finite(client.warmupRequests), bytesDownloaded: finite(client.warmupBytesDownloaded),
        bytesConsumed: finite(client.warmupBytesConsumed), metadataHits: finite(client.warmupMetadataHits),
        foregroundEvictions: finite(client.warmupForegroundEvictions), memoryCapViolations: finite(client.warmupMemoryCapViolations),
        adaptiveReadAheadEnabled: false,
      },
      streams: recent(client.recentTraces).map((trace) => ({
        utc: trace.timestamp, correlationId: correlation(trace.correlationId),
        transport: enumValue(trace.transport, sources),
        kind: enumValue(trace.kind, ['audio', 'artwork', 'lyrics', 'metadata', 'stream', 'flac-sanitize', 'alac-decode', 'alac-probe', 'warmup']),
        method: trace.method === 'HEAD' ? 'HEAD' : 'GET', range: range(trace.rangeHeader),
        status: finite(trace.statusCode), bytes: finite(trace.bytesDelivered),
        durationMs: finite(trace.durationMs), headersMs: finite(trace.headersMs),
        firstByteMs: finite(trace.firstByteMs), recovered: bool(trace.recovered), speculative: bool(trace.speculative),
        error: enumValue(trace.errorCode, errorCodes),
      })),
    } : null,
  };
}

export interface ExportPlaybackTraceOptions {
  host?: ConnectDiagnosticsSnapshot | null;
  client?: ClientDiagnosticsSnapshot | null;
  blockerActive?: boolean | null;
  runtimeIdentity?: RuntimeDiagnosticsIdentity | null;
  suggestedFileName?: string;
}

export async function exportPlaybackTraceReport(
  options: ExportPlaybackTraceOptions = {},
): Promise<ExportPlaybackDiagnosticsResult> {
  const api = typeof window === 'undefined' ? undefined : window.losslessApi;
  if (!api?.exportPlaybackDiagnosticsJson) return { canceled: false, error: 'PLAYBACK_DIAGNOSTICS_EXPORT_UNAVAILABLE' };
  try {
    const requestedSession = getSnapshot().sessionId;
    const identity = options.runtimeIdentity ?? (await api.getRuntimeDiagnosticsIdentity?.().catch(() => null));
    if (requestedSession !== getSnapshot().sessionId) {
      return { canceled: false, error: 'PLAYBACK_DIAGNOSTICS_SESSION_CHANGED' };
    }
    const report = buildPlaybackTraceReport(options.host, options.client, options.blockerActive, identity);
    const { sessionId: exportedSessionId, state: exportedState } = report.session;
    const result = await api.exportPlaybackDiagnosticsJson({
      reportJson: JSON.stringify(report, null, 2),
      suggestedFileName: options.suggestedFileName,
    });
    if (!result.canceled && !result.error && exportedSessionId !== null &&
        exportedSessionId === sessionId && exportedState === state &&
        report.session.eventCount === events.size && exportedState === 'stopped') {
      playbackTrace.markExported();
    }
    return result;
  } catch {
    return { canceled: false, error: 'PLAYBACK_DIAGNOSTICS_SAVE_FAILED' };
  }
}

