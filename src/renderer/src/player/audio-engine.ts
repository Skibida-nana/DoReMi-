import { buildTrackMediaUrl } from '../../../shared/contracts/media-protocol';
import { parseGdriveTrackId } from '../../../shared/contracts/cloud-drive';
import { trackLibrarySource } from '../../../shared/contracts/library-source';
import type {
  AudioDspRuntimeSnapshot,
  AudioLabSettings,
} from '../../../shared/types/audio-dsp';
import type { VerifyTrackResult } from '../../../shared/types/library';
import type {
  AudioEngineController,
  PlaybackContextDescriptor,
  PlaybackControlState,
  PlaybackErrorDetails,
  PlaybackQueueEntry,
  PlaybackQueueState,
  PlaybackState,
  PlaybackStatus,
  RepeatMode,
} from '../../../shared/types/player';
import {
  PlaybackQueueController,
} from './playback-queue';
import type {
  FadeDurationSec,
  ListeningSessionInput,
  PlaybackTransitionSettings,
} from '../../../shared/types/stage5';
import type {
  ListeningEventInput,
  ListeningOutputMode,
  ListeningPlaybackEngine,
  ListeningSkipReason,
  ListeningSourceType,
} from '../../../shared/types/listening-history';
import type {
  ComputedReplayGain,
  DiagnosticRecordInput,
  ReplayGainSettings,
  TrackReplayGainMetadata,
} from '../../../shared/types/stage6';
import type { TrackRecord } from '../../../shared/types/track';
import {
  DEFAULT_REPLAYGAIN_SETTINGS,
  computeReplayGainMultiplier,
  normalizeReplayGainSettings,
} from '../../../shared/utils/replaygain';
import {
  AudioDspGraph,
  createBrowserAudioContextFactory,
  type AudioContextFactory,
} from './audio-dsp';
import {
  buildPlaybackErrorDetails,
  type MediaErrorContext,
} from './playback-error';
import { playbackTrace, type TraceValue } from './playback-trace';
import {
  NativeAudioAdapter,
  createBrowserNativeAudioTransport,
  describeNativeErrorCode,
  detectPureAudioConflict,
  type NativeAudioRuntimeSnapshot,
  type NativeAudioTransport,
  type PlaybackEngineMode,
} from './native-audio-adapter';
import type {
  FallbackPolicy,
  NativeAudioCapabilities,
  NativeAudioEvent,
  OutputDeviceInfo,
  OutputMode,
} from '../../../shared/types/native-audio';
import {
  NALI_SPECTRUM_BINS,
  type NaliDspSettings,
} from '../../../shared/types/nali-dsp';

export interface MediaErrorLike {
  readonly code: number;
  readonly message?: string;
}

/**
 * Minimal subset of HTMLAudioElement used by AudioEngine.
 * Allows deterministic unit testing in Node.js while using the real HTMLAudioElement in Electron.
 */
export interface AudioElementLike {
  src: string;
  readonly currentSrc?: string;
  crossOrigin?: string | null;
  currentTime: number;
  readonly duration: number;
  volume: number;
  muted: boolean;
  preload: string;
  readonly paused: boolean;
  readonly ended: boolean;
  readonly readyState?: number;
  readonly seeking?: boolean;
  readonly networkState?: number;
  readonly playbackRate?: number;
  readonly buffered?: TimeRanges;
  readonly error: MediaErrorLike | null;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface RemoteTrackDiagnosticHint {
  errorCode: string | null;
  statusCode: number | null;
  detail: string | null;
}

export interface ExternalTrackResolver {
  ownsTrackId(trackId: string): boolean;
  getTrack(trackId: string): TrackRecord | null;
  resolveMediaUrl(trackId: string): string;
  isTrackPlayable(trackId: string): boolean;
  getSourceType?(trackId: string): ListeningSourceType;
  resolveAutoContinue?(request: AutoContinueRequest): Promise<AutoContinueResolution | null>;
  resolveRemoteDiagnosticHint?(trackId: string): Promise<RemoteTrackDiagnosticHint | null>;
}

export interface AutoContinueRequest {
  lastTrackId: string | null;
  lastContext: PlaybackContextDescriptor | null;
  shuffleEnabled: boolean;
  recentTrackIds: string[];
}

export interface AutoContinueResolution {
  context: PlaybackContextDescriptor;
  startTrackId?: string;
}

export type AutoContinueResolver = (
  request: AutoContinueRequest,
) => AutoContinueResolution | null;

export interface AudioEngineDependencies {
  createAudioElement?: () => AudioElementLike;
  /** Optional Web Audio Context factory (defaults to browser AudioContext; null in Node.js tests unless explicitly injected) */
  createAudioContext?: AudioContextFactory | null;
  verifyTrack?: (trackId: string) => Promise<VerifyTrackResult>;
  onTrackMissing?: (trackId: string) => void;
  onSessionCheckpoint?: (session: ListeningSessionInput) => void;
  onListeningEvent?: (event: ListeningEventInput) => void;
  initialPrivateListening?: boolean;
  onDiagnostic?: (entry: DiagnosticRecordInput) => void;
  /** Optional shared queue controller (Single Source of Truth across app UI & engine) */
  queueController?: PlaybackQueueController;
  /** Optional callback when auto-advance / next / prev lands on a track outside local TrackRecord catalog */
  onExternalEntryActivated?: (entry: PlaybackQueueEntry) => Promise<void> | void;
  /** Optional resolver for non-local tracks (e.g. Phase 6.1 Remote Playback Source Adapter) */
  externalTrackResolver?: ExternalTrackResolver;
  /** Optional continuation resolver when local playlist/album/queue ends cleanly (Phase 6.1.1 IMP-04) */
  autoContinueResolver?: AutoContinueResolver;
  /** Optional policy blocker (e.g. Sleep Timer end-of-track/expired) preventing Auto Continue */
  shouldBlockAutoContinue?: () => boolean;
  /** Optional predicate indicating a Remote transport handover/reconnection is actively recovering `trackId` (Phase 6.4) */
  isRemoteHandoverPending?: (trackId: string) => boolean;
  /** Optional initial auto-continue preference (default: true) */
  autoContinueEnabled?: boolean;
  /** Optional step interval override in ms for deterministic unit tests (default: 24ms) */
  fadeStepMs?: number;
  /** Optional clock override in ms for deterministic unit tests */
  nowMs?: () => number;
  /** Optional NRC-03/04 Native Audio transport override (defaults to browser IPC if available) */
  nativeTransport?: NativeAudioTransport | null;
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>);
}

function isNativeCandidateCodec(track: TrackRecord): boolean {
  const codec = (track.codec || '').toUpperCase();
  const container = (track.container || '').toUpperCase();
  if (codec.includes('FLAC') || container === 'FLAC') return true;
  if (codec.includes('ALAC')) return true;
  if (codec.includes('WAV') || codec.includes('PCM') || container === 'WAV') return true;
  if (isTauriRuntime()) {
    if (codec.includes('MP3') || container === 'MP3') return true;
    if (codec.includes('AAC') || container === 'M4A' || container === 'AAC' || container === 'MP4') return true;
    if (codec.includes('VORBIS') || codec.includes('OGG') || container === 'OGG') return true;
    if (codec.includes('OPUS') || container === 'OPUS') return true;
  }
  return false;
}

const DEFAULT_VOLUME = 0.85;
const VALID_FADE_DURATIONS = new Set<FadeDurationSec>([0.5, 1, 2, 3]);

type TraceAction = 'play' | 'playFromContext' | 'next' | 'previous' | 'natural-end' | 'retry';
type TraceActionStart = { action: TraceAction; at: number; sessionId: string | null };
type TransitionMilestone =
  | 'T1_playback_intent' | 'T2_queue_selection' | 'T3_prev_source_cancelled' | 'T4_source_resolved'
  | 'T10_media_ready' | 'T11_playing_event' | 'T12_time_advancing';

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function extractTrackReplayGainMeta(track: TrackRecord | null): TrackReplayGainMetadata | null {
  if (!track) {
    return null;
  }
  const trackGainDb =
    typeof track.replaygain_track_gain_db === 'number' && Number.isFinite(track.replaygain_track_gain_db)
      ? track.replaygain_track_gain_db
      : null;
  const albumGainDb =
    typeof track.replaygain_album_gain_db === 'number' && Number.isFinite(track.replaygain_album_gain_db)
      ? track.replaygain_album_gain_db
      : null;
  const trackPeak =
    typeof track.replaygain_track_peak === 'number' && Number.isFinite(track.replaygain_track_peak)
      ? track.replaygain_track_peak
      : null;
  const albumPeak =
    typeof track.replaygain_album_peak === 'number' && Number.isFinite(track.replaygain_album_peak)
      ? track.replaygain_album_peak
      : null;
  if (
    trackGainDb === null &&
    albumGainDb === null &&
    trackPeak === null &&
    albumPeak === null
  ) {
    return null;
  }
  return { trackGainDb, albumGainDb, trackPeak, albumPeak };
}

interface ActiveListeningSession {
  sessionId: string;
  eventId: string;
  track: TrackRecord;
  sourceType: ListeningSourceType;
  startedAtMs: number;
  lastEndedAtMs: number;
  accumulatedMs: number;
  activeSegmentStartMs: number | null;
  intervals: Array<{ startMs: number; endMs: number }>;
  lastFlushedMs: number;
  seekCount: number;
  repeatCount: number;
}

/**
 * Singleton Audio Engine wrapping a single HTMLAudioElement + Web Audio DSP Graph
 * for the entire application lifecycle.
 *
 * Gain ownership invariant (NO double attenuation):
 * - Direct Playback Path (when Web Audio DSP is not active):
 *   `audio.volume = clamp(userVolume * fadeMultiplier * directReplayGain, 0, 1)`, `audio.muted = muted`.
 * - DSP Playback Path (once MediaElementAudioSourceNode is attached):
 *   `audio.volume = 1.0`, `audio.muted = false`;
 *   `replayGainNode`, `preampNode`, active EQ chain, `fadeGainNode`, `userVolumeNode`, and `muteGainNode`
 *   each own exactly ONE independent stage.
 */
export class AudioEngine implements AudioEngineController {
  private readonly audio: AudioElementLike;
  private readonly dsp: AudioDspGraph;
  private readonly verifyTrackFn?: (trackId: string) => Promise<VerifyTrackResult>;
  private readonly onTrackMissingFn?: (trackId: string) => void;
  private readonly onSessionCheckpointFn?: (session: ListeningSessionInput) => void;
  private readonly onListeningEventFn?: (event: ListeningEventInput) => void;
  private privateListeningEnabled = false;
  private lastEndedTrackId: string | null = null;
  private consecutiveRepeatCount = 0;
  private readonly onDiagnosticFn?: (entry: DiagnosticRecordInput) => void;
  private readonly onExternalEntryActivatedFn?: (
    entry: PlaybackQueueEntry,
  ) => Promise<void> | void;
  private externalTrackResolver?: ExternalTrackResolver;
  private autoContinueResolver?: AutoContinueResolver;
  private shouldBlockAutoContinueFn?: () => boolean;
  private isRemoteHandoverPendingFn?: (trackId: string) => boolean;
  private autoContinueEnabled = true;
  private explicitStopped = false;
  private playIntent = false;
  private mediaRunning = false;
  private mediaHasStarted = false;
  private recoveryRequest: number | null = null;
  private readonly fadeStepMs: number;
  private readonly nowMs: () => number;
  private readonly listeners = new Set<(state: PlaybackState) => void>();
  private readonly coreListeners = new Set<(state: PlaybackState) => void>();
  private readonly dspListeners = new Set<(snapshot: AudioDspRuntimeSnapshot) => void>();
  readonly queueController: PlaybackQueueController;

  private trackCatalog = new Map<string, TrackRecord>();
  private trackCatalogOrder: TrackRecord[] = [];
  private currentTrackId: string | null = null;
  private currentTrackSnapshot: TrackRecord | null = null;
  private currentQueueEntryId: string | null = null;
  private status: PlaybackStatus = 'idle';
  private currentTimeSeconds = 0;
  private durationSeconds = 0;
  private volume = DEFAULT_VOLUME;
  private muted = false;
  private errorMessage: string | null = null;
  private playbackError: PlaybackErrorDetails | null = null;
  private playRequestSeq = 0;
  private playbackGeneration = 0;
  private endedHandledGeneration = 0;
  private currentAttemptId = 'pb-init';
  private activeAudioSrc: string | null = null;
  private switchingTrack = false;
  private inAudioPlayCall = false;
  private currentAttemptFromAutoAdvance = false;
  private currentAttemptStartedPlaying = false;
  private lastLoggedFailureAttemptId: string | null = null;
  private cachedSnapshot: PlaybackState;
  private cachedCoreSnapshot: PlaybackState;
  private cachedCanNext = false;
  private canNextDirty = true;
  private cachedDspSnapshot: AudioDspRuntimeSnapshot;
  private unsubscribeQueueController: (() => void) | null = null;

  // Stage 5: Fade In/Out transition state (never mutates `this.volume`)
  private transitionConfig: PlaybackTransitionSettings = {
    enabled: false,
    durationSec: 1,
  };
  private fadeToken = 0;
  private activeFadeTimer: ReturnType<typeof setInterval> | null = null;
  private activeFadeTimeout: ReturnType<typeof setTimeout> | null = null;
  private activeFadeResolve: ((completed: boolean) => void) | null = null;
  private currentFadeMultiplier = 1;

  // Phase 7: ReplayGain integration
  private replayGainSettings: ReplayGainSettings = { ...DEFAULT_REPLAYGAIN_SETTINGS };
  private activeReplayGain: ComputedReplayGain = computeReplayGainMultiplier(
    DEFAULT_REPLAYGAIN_SETTINGS,
    null,
  );

  // Stage 5: Real active listening session tracker
  private activeSession: ActiveListeningSession | null = null;

  // NRC-03/04: Experimental Native Audio Engine & WASAPI controller
  private readonly nativeAdapter: NativeAudioAdapter;
  private activeTrackEngine: PlaybackEngineMode = 'existing';
  private unsubscribeNativeEvents: (() => void) | null = null;
  private nativeInterpTimer: ReturnType<typeof setInterval> | null = null;
  private lastNativeVizPollMs = 0;

  constructor(deps: AudioEngineDependencies = {}) {
    const createEl =
      deps.createAudioElement ??
      (() => {
        const el = new Audio();
        el.preload = 'metadata';
        el.crossOrigin = 'anonymous';
        return el as unknown as AudioElementLike;
      });

    this.audio = createEl();
    this.audio.preload = 'metadata';
    // Required for lossless-media:// custom protocol CORS -> MediaElementAudioSourceNode
    if ('crossOrigin' in this.audio || typeof HTMLAudioElement !== 'undefined') {
      try {
        this.audio.crossOrigin = 'anonymous';
      } catch {
        // Ignore on custom mock objects without setter
      }
    }
    this.audio.volume = this.volume;
    this.audio.muted = this.muted;

    const contextFactory =
      deps.createAudioContext !== undefined
        ? deps.createAudioContext
        : createBrowserAudioContextFactory();
    this.dsp = new AudioDspGraph(this.audio, contextFactory);
    this.dsp.setUserVolume(this.volume, true);
    this.dsp.setMuted(this.muted, true);
    this.dsp.setFadeGainImmediate(1);

    this.verifyTrackFn = deps.verifyTrack;
    this.onTrackMissingFn = deps.onTrackMissing;
    this.onSessionCheckpointFn = deps.onSessionCheckpoint;
    this.onListeningEventFn = deps.onListeningEvent;
    this.privateListeningEnabled = Boolean(deps.initialPrivateListening);
    this.onDiagnosticFn = deps.onDiagnostic;
    this.onExternalEntryActivatedFn = deps.onExternalEntryActivated;
    this.externalTrackResolver = deps.externalTrackResolver;
    this.autoContinueResolver = deps.autoContinueResolver;
    this.shouldBlockAutoContinueFn = deps.shouldBlockAutoContinue;
    this.isRemoteHandoverPendingFn = deps.isRemoteHandoverPending;
    this.autoContinueEnabled =
      typeof deps.autoContinueEnabled === 'boolean' ? deps.autoContinueEnabled : true;
    this.fadeStepMs = Math.max(8, deps.fadeStepMs ?? 24);
    this.nowMs = deps.nowMs ?? (() => Date.now());
    const nativeTransport =
      deps.nativeTransport !== undefined
        ? deps.nativeTransport
        : createBrowserNativeAudioTransport();
    this.nativeAdapter = new NativeAudioAdapter(nativeTransport, this.nowMs);
    this.unsubscribeNativeEvents = this.nativeAdapter.subscribeEvents((event) => {
      this.handleNativeAudioEvent(event);
    });

    this.queueController =
      deps.queueController ??
      new PlaybackQueueController({
        isTrackPlayable: (trackId) => this.isLocalTrackPlayable(trackId),
        getTrackMeta: (trackId) => this.resolveTrackMetaForQueue(trackId),
      });
    this.unsubscribeQueueController = this.queueController.subscribe(() => {
      this.canNextDirty = true;
      this.emitState();
    });

    this.bindAudioEvents();
    this.cachedSnapshot = this.buildSnapshot();
    this.cachedCoreSnapshot = this.cachedSnapshot;
    this.cachedDspSnapshot = this.dsp.getRuntimeSnapshot();
  }

  private isLocalTrackPlayable(trackId: string): boolean {
    if (this.externalTrackResolver?.ownsTrackId(trackId)) {
      return this.externalTrackResolver.isTrackPlayable(trackId);
    }
    const track = this.trackCatalog.get(trackId);
    return Boolean(track && track.status === 'available');
  }

  setExternalTrackResolver(resolver: ExternalTrackResolver | undefined): void {
    this.externalTrackResolver = resolver;
  }

  setAutoContinueEnabled(enabled: boolean): void {
    this.autoContinueEnabled = Boolean(enabled);
    if (!this.autoContinueEnabled) {
      this.queueController.clearPreparedRecommendations();
    } else {
      this.schedulePredictiveAutoContinue();
    }
  }

  isAutoContinueEnabled(): boolean {
    return this.autoContinueEnabled;
  }

  setAutoContinueResolver(resolver: AutoContinueResolver | undefined): void {
    this.autoContinueResolver = resolver;
  }

  setAutoContinueBlocker(fn: (() => boolean) | undefined): void {
    this.shouldBlockAutoContinueFn = fn;
  }

  setRemoteHandoverPendingPredicate(fn: ((trackId: string) => boolean) | undefined): void {
    this.isRemoteHandoverPendingFn = fn;
  }

  /**
   * Phase 6.4 Playback-Aware Transport Handover & Position Recovery.
   * Reopens the SAME logical track (`remote::<hostId>::<trackId>`) on the newly verified transport
   * at the exact media clock position WITHOUT mutating Queue, Shuffle, Repeat, Volume, EQ, ReplayGain,
   * or creating duplicate listening sessions. Strictly respects intervening user Pause/Stop/Next/Track intent.
   */
  async recoverCurrentTrackTransport(options: {
    expectedTrackId: string;
    targetTimeSeconds?: number;
    shouldPlay?: boolean;
    handoverSeq: number;
  }): Promise<{
    recovered: boolean;
    positionBeforeSec: number;
    positionAfterSec: number;
  }> {
    const posBefore = Number.isFinite(this.currentTimeSeconds) ? this.currentTimeSeconds : 0;
    if (
      this.explicitStopped ||
      !this.currentTrackId ||
      this.currentTrackId !== options.expectedTrackId
    ) {
      return { recovered: false, positionBeforeSec: posBefore, positionAfterSec: posBefore };
    }

    const track = this.getCurrentTrack();
    if (!track || !this.externalTrackResolver?.ownsTrackId(track.id)) {
      return { recovered: false, positionBeforeSec: posBefore, positionAfterSec: posBefore };
    }

    // Preserve user Pause intent: if user explicitly paused during handover, NEVER force autoplay!
    const effectiveShouldPlay = this.playIntent && options.shouldPlay !== false;

    const desiredTime = clamp(
      options.targetTimeSeconds !== undefined && Number.isFinite(options.targetTimeSeconds)
        ? options.targetTimeSeconds
        : posBefore,
      0,
      this.durationSeconds > 0 ? Math.max(0, this.durationSeconds - 0.05) : 86_400,
    );

    const requestToken = ++this.playRequestSeq;
    this.cancelActiveFade(true);
    // Pause active listening segment during stream switch so reconnection delay is never counted
    this.pauseSessionSegment(false);

    let baseMediaUrl: string;
    try {
      baseMediaUrl = this.externalTrackResolver.resolveMediaUrl(track.id);
    } catch {
      return { recovered: false, positionBeforeSec: posBefore, positionAfterSec: posBefore };
    }
    const mediaUrl = `${baseMediaUrl}${baseMediaUrl.includes('?') ? '&' : '?'}ho=${options.handoverSeq}`;

    this.switchingTrack = true;
    this.audio.pause();
    this.switchingTrack = false;

    this.errorMessage = null;
    this.playbackError = null;
    this.activeAudioSrc = mediaUrl;
    this.playIntent = effectiveShouldPlay;
    this.mediaRunning = false;
    this.recoveryRequest = effectiveShouldPlay ? requestToken : null;
    if (effectiveShouldPlay) {
      this.status = 'loading';
    } else {
      this.status = 'paused';
    }
    this.currentTimeSeconds = desiredTime;
    this.emitState();

    // Wait cleanly for loadedmetadata before seeking & playing so Chromium Range demuxer
    // seeks exactly once instead of double-seeking during play().
    const waitMeta = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.audio.removeEventListener('loadedmetadata', done);
        this.audio.removeEventListener('canplay', done);
        resolve();
      };
      const timer = setTimeout(done, 2_500);
      this.audio.addEventListener('loadedmetadata', done);
      this.audio.addEventListener('canplay', done);
    });

    this.audio.src = mediaUrl;
    this.audio.load();
    await waitMeta;

    if (requestToken !== this.playRequestSeq) {
      return {
        recovered: false,
        positionBeforeSec: posBefore,
        positionAfterSec: this.currentTimeSeconds,
      };
    }

    const maxDur =
      Number.isFinite(this.audio.duration) && this.audio.duration > 0
        ? Math.max(0, this.audio.duration - 0.05)
        : desiredTime;
    const boundedTarget = clamp(desiredTime, 0, maxDur);
    if (boundedTarget > 0) {
      try {
        this.audio.currentTime = boundedTarget;
      } catch {
        // Ignore on mock audio element
      }
    }
    this.currentTimeSeconds = boundedTarget;

    if (!effectiveShouldPlay) {
      this.status = 'paused';
      this.emitState();
      return {
        recovered: true,
        positionBeforeSec: posBefore,
        positionAfterSec: this.currentTimeSeconds,
      };
    }

    if (this.dsp.canInitialize()) {
      await this.ensureDspReady();
      if (requestToken !== this.playRequestSeq) {
        return {
          recovered: false,
          positionBeforeSec: posBefore,
          positionAfterSec: this.currentTimeSeconds,
        };
      }
    }

    try {
      this.inAudioPlayCall = true;
      await this.audio.play();
      this.inAudioPlayCall = false;
      if (requestToken !== this.playRequestSeq) {
        return {
          recovered: false,
          positionBeforeSec: posBefore,
          positionAfterSec: this.currentTimeSeconds,
        };
      }
      if (this.dsp.isActive()) {
        await this.dsp.resumeIfSuspended();
        if (requestToken !== this.playRequestSeq) {
          return { recovered: false, positionBeforeSec: posBefore, positionAfterSec: this.currentTimeSeconds };
        }
        this.emitDspState();
      }
      this.status = 'playing';
      this.recoveryRequest = null;
      this.errorMessage = null;
      this.playbackError = null;
      this.currentAttemptStartedPlaying = true;
      this.startOrResumeSession(track);
      this.emitState();
      return {
        recovered: true,
        positionBeforeSec: posBefore,
        positionAfterSec: this.currentTimeSeconds,
      };
    } catch {
      this.inAudioPlayCall = false;
      if (requestToken === this.playRequestSeq) {
        this.recoveryRequest = null;
        this.emitState();
      }
      return {
        recovered: false,
        positionBeforeSec: posBefore,
        positionAfterSec: this.currentTimeSeconds,
      };
    }
  }

  private resolveTrackMetaForQueue(trackId: string) {
    const rec =
      this.trackCatalog.get(trackId) ?? this.externalTrackResolver?.getTrack(trackId) ?? null;
    if (!rec) {
      return { trackId };
    }
    return {
      trackId,
      albumTitle: rec.album,
      albumArtist: rec.album_artist ?? null,
      artist: rec.artist,
    };
  }

  // ---------------------------------------------------------------------------
  // Phase 7: Audio Lab DSP & ReplayGain Controls
  // ---------------------------------------------------------------------------

  async ensureDspReady(): Promise<boolean> {
    if (!this.dsp.canInitialize()) {
      return false;
    }
    const ok = await this.dsp.ensureInitialized();
    if (ok) {
      // Pin HTMLAudioElement to unity unmuted so DSP GainNodes are the SOLE gain owners
      this.audio.volume = 1;
      this.audio.muted = false;
      this.dsp.setUserVolume(this.volume, true);
      this.dsp.setMuted(this.muted, true);
      this.dsp.setFadeGainImmediate(this.currentFadeMultiplier);
      this.dsp.setReplayGain(this.replayGainSettings, this.activeReplayGain, true);
    } else if (!this.dsp.isSourceBound()) {
      // Safe fallback to Direct Playback Path
      this.applyDirectAudioGain();
    }
    this.emitDspState();
    return ok;
  }

  setAudioLabSettings(settings: AudioLabSettings): void {
    this.dsp.setSettings(settings);
    // Lazily initialize WebAudio DSP only when Existing Engine owns playback (no double DSP in Native mode)
    if (
      this.activeTrackEngine !== 'native' &&
      settings.enabled &&
      this.dsp.canInitialize() &&
      !this.dsp.isActive() &&
      (this.status === 'playing' || this.status === 'paused' || this.status === 'loading')
    ) {
      void this.ensureDspReady();
      this.syncNativePureAudioConflict();
      this.syncNativeDsp();
      return;
    }
    this.syncNativePureAudioConflict();
    this.syncNativeDsp();
    this.emitDspState();
  }

  getAudioLabSettings(): AudioLabSettings {
    return this.dsp.getSettings();
  }

  setReplayGainSettings(partial: Partial<ReplayGainSettings>): void {
    this.replayGainSettings = normalizeReplayGainSettings({
      ...this.replayGainSettings,
      ...partial,
    });
    this.recomputeTrackReplayGain(this.getCurrentTrack(), false);
    this.syncNativePureAudioConflict();
    this.syncNativeDsp();
    this.emitDspState();
  }

  getReplayGainSettings(): ReplayGainSettings {
    return { ...this.replayGainSettings };
  }

  getDspRuntimeSnapshot(): AudioDspRuntimeSnapshot {
    return this.cachedDspSnapshot;
  }

  subscribeDsp(listener: (snapshot: AudioDspRuntimeSnapshot) => void): () => void {
    this.dspListeners.add(listener);
    return () => {
      this.dspListeners.delete(listener);
    };
  }

  readSpectrumData(target: Uint8Array): boolean {
    if (this.activeTrackEngine === 'native') {
      const settings = this.dsp.getSettings();
      const snap = this.nativeAdapter.getSnapshot();
      if (!settings.spectrumEnabled || snap.pureAudioRequested || this.status !== 'playing') {
        return false;
      }
      const now = this.nowMs();
      if (now - this.lastNativeVizPollMs >= 24) {
        this.lastNativeVizPollMs = now;
        void this.nativeAdapter.queryVisualization();
      }
      const frame = snap.visualizationFrame;
      if (!frame || frame.spectrum.length === 0) {
        return false;
      }
      const count = Math.min(target.length, frame.spectrum.length);
      for (let i = 0; i < count; i += 1) {
        const mag = frame.spectrum[i] ?? 0;
        target[i] = Math.min(255, Math.max(0, Math.round(mag * 255)));
      }
      for (let i = count; i < target.length; i += 1) {
        target[i] = 0;
      }
      return true;
    }
    return this.dsp.readSpectrumData(target);
  }

  getAnalyserBinCount(): number {
    if (this.activeTrackEngine === 'native') {
      const settings = this.dsp.getSettings();
      const snap = this.nativeAdapter.getSnapshot();
      if (!settings.spectrumEnabled || snap.pureAudioRequested) {
        return 0;
      }
      return snap.visualizationFrame?.spectrum?.length || NALI_SPECTRUM_BINS;
    }
    return this.dsp.getAnalyserBinCount();
  }

  private buildNaliDspPayload(
    track: TrackRecord | null = this.getCurrentTrack(),
  ): Omit<NaliDspSettings, 'version' | 'revision'> {
    const settings = this.dsp.getSettings();
    const slot = settings.slots[settings.activeSlot];
    return {
      audioLab: {
        enabled: settings.enabled,
        spectrumEnabled: settings.spectrumEnabled,
        slot,
      },
      replayGain: { ...this.replayGainSettings },
      trackReplayGain: extractTrackReplayGainMeta(track),
      volume: this.volume,
      muted: this.muted,
      transition: { ...this.transitionConfig },
    };
  }

  private syncNativeDsp(track: TrackRecord | null = this.getCurrentTrack()): void {
    if (
      this.nativeAdapter.getRequestedEngine() !== 'native' ||
      !this.nativeAdapter.isBackendEnabled()
    ) {
      return;
    }
    void this.nativeAdapter.setDsp(this.buildNaliDspPayload(track));
  }

  getDspDebugNodes() {
    return this.dsp.getDebugNodes();
  }

  dispose(): void {
    this.finalizeSession(true);
    this.cancelActiveFade(true);
    this.stopNativeInterpolation();
    this.audio.pause();
    this.dsp.dispose();
    void this.nativeAdapter.stop();
    this.unsubscribeNativeEvents?.();
    this.unsubscribeNativeEvents = null;
    this.nativeAdapter.dispose();
    this.unsubscribeQueueController?.();
    this.unsubscribeQueueController = null;
    this.listeners.clear();
    this.dspListeners.clear();
  }

  // ---------------------------------------------------------------------------
  // NRC-03/04 Native Audio Control & Single Playback Ownership
  // ---------------------------------------------------------------------------

  async initializeNativeAudio(): Promise<NativeAudioCapabilities> {
    this.syncNativePureAudioConflict();
    return this.nativeAdapter.initialize();
  }

  getNativeAudioSnapshot(): NativeAudioRuntimeSnapshot {
    return this.nativeAdapter.getSnapshot();
  }

  subscribeNativeAudio(listener: (snapshot: NativeAudioRuntimeSnapshot) => void): () => void {
    return this.nativeAdapter.subscribeSnapshot(listener);
  }

  async refreshNativeOutputDevices(): Promise<OutputDeviceInfo[]> {
    return this.nativeAdapter.refreshDevices();
  }

  async setNativeOutputMode(mode: OutputMode, fallbackPolicy: FallbackPolicy = 'shared') {
    const res = await this.nativeAdapter.setOutputMode(mode, fallbackPolicy);
    return res;
  }

  async selectNativeOutputDevice(deviceId: string | null) {
    return this.nativeAdapter.selectOutputDevice(deviceId);
  }

  async setNativePureAudio(enabled: boolean) {
    const conflict = this.computePureAudioConflict();
    this.nativeAdapter.setPureAudioConflict(conflict);
    return this.nativeAdapter.setPureAudio(enabled, conflict);
  }

  async setPlaybackEngineMode(targetMode: PlaybackEngineMode): Promise<void> {
    const prevRequested = this.nativeAdapter.getRequestedEngine();
    if (prevRequested === targetMode && this.activeTrackEngine === targetMode) {
      return;
    }
    const capturedTrackId = this.currentTrackId;
    const capturedPos = this.currentTimeSeconds;
    const wasPlaying =
      this.playIntent && (this.status === 'playing' || this.status === 'loading');
    const currentEntry = this.queueController.getState().currentEntry;

    // Release active output cleanly before granting ownership to target engine
    this.switchingTrack = true;
    this.audio.pause();
    this.switchingTrack = false;
    this.activeAudioSrc = null;
    this.mediaRunning = false;
    this.stopNativeInterpolation();
    if (this.activeTrackEngine === 'native') {
      await this.nativeAdapter.stop();
    }

    this.nativeAdapter.setRequestedEngine(targetMode);
    this.activeTrackEngine = 'existing';

    if (currentEntry && capturedTrackId === currentEntry.trackId) {
      await this.playQueueEntry(currentEntry, {
        fromAutoAdvance: false,
        startPaused: !wasPlaying,
      });
      if (
        capturedPos > 0 &&
        this.currentTrackId === capturedTrackId &&
        (this.status === 'playing' || this.status === 'paused')
      ) {
        this.seek(capturedPos);
      }
    }
  }

  private computePureAudioConflict(): string | null {
    return detectPureAudioConflict({
      audioLab: this.dsp.getSettings(),
      replayGain: this.replayGainSettings,
      transition: this.transitionConfig,
    });
  }

  private syncNativePureAudioConflict(): void {
    this.nativeAdapter.setPureAudioConflict(this.computePureAudioConflict());
  }

  private startNativeInterpolation(): void {
    if (this.nativeInterpTimer) return;
    this.nativeInterpTimer = setInterval(() => {
      if (this.activeTrackEngine !== 'native' || this.status !== 'playing') {
        this.stopNativeInterpolation();
        return;
      }
      const nextPos = this.nativeAdapter.getInterpolatedPositionSeconds();
      if (Math.abs(nextPos - this.currentTimeSeconds) >= 0.05) {
        this.currentTimeSeconds = nextPos;
        this.emitState();
      }
    }, 200);
  }

  private stopNativeInterpolation(): void {
    if (this.nativeInterpTimer) {
      clearInterval(this.nativeInterpTimer);
      this.nativeInterpTimer = null;
    }
  }

  private handleNativeAudioEvent(event: NativeAudioEvent): void {
    if (this.activeTrackEngine !== 'native') {
      return;
    }
    if (event.type === 'deviceChanged') {
      return;
    }
    if (event.type === 'processFailure') {
      this.stopNativeInterpolation();
      this.finalizeSession(true);
      this.activeTrackEngine = 'existing';
      this.nativeAdapter.markActiveEngine('existing', describeNativeErrorCode(event.data.code));
      this.mediaRunning = false;
      this.playIntent = false;
      this.setErrorState(
        buildPlaybackErrorDetails({
          attemptId: this.currentAttemptId,
          stage: 'runtime-media',
          track: this.getCurrentTrack(),
          explicitCode: 'ERR_AUDIO_OUTPUT_INIT',
          explicitMessage: describeNativeErrorCode(event.data.code),
        }),
      );
      this.emitState();
      return;
    }

    if (event.generation !== this.playbackGeneration) {
      return;
    }

    switch (event.type) {
      case 'ready':
      case 'duration':
        if (event.data.durationSeconds !== null && event.data.durationSeconds > 0) {
          this.durationSeconds = event.data.durationSeconds;
        }
        this.emitState();
        break;
      case 'playing':
        this.status = 'playing';
        this.mediaRunning = true;
        this.currentTimeSeconds = event.data.positionSeconds;
        if (event.data.durationSeconds !== null && event.data.durationSeconds > 0) {
          this.durationSeconds = event.data.durationSeconds;
        }
        this.startNativeInterpolation();
        this.emitState();
        break;
      case 'paused':
        this.stopNativeInterpolation();
        this.pauseSessionSegment(true);
        this.status = 'paused';
        this.mediaRunning = false;
        this.currentTimeSeconds = event.data.positionSeconds;
        this.emitState();
        break;
      case 'buffering':
        this.pauseSessionSegment(false);
        this.status = 'loading';
        this.mediaRunning = false;
        this.emitState();
        break;
      case 'position':
        this.currentTimeSeconds = event.data.positionSeconds;
        if (event.data.durationSeconds !== null && event.data.durationSeconds > 0) {
          this.durationSeconds = event.data.durationSeconds;
        }
        if (this.status === 'playing' && this.activeSession) {
          this.emitSessionCheckpoint(false);
        }
        this.emitState();
        break;
      case 'seekCompleted':
        this.currentTimeSeconds = event.data.positionSeconds;
        if (event.data.durationSeconds !== null && event.data.durationSeconds > 0) {
          this.durationSeconds = event.data.durationSeconds;
        }
        if (this.status === 'playing' && this.mediaRunning) {
          const current = this.getCurrentTrack();
          if (current) this.startOrResumeSession(current);
        }
        this.emitState();
        break;
      case 'ended': {
        this.stopNativeInterpolation();
        if (this.endedHandledGeneration === this.playbackGeneration) {
          return;
        }
        this.endedHandledGeneration = this.playbackGeneration;
        const endedGeneration = this.playbackGeneration;
        const endedRequest = this.playRequestSeq;
        const traceAction = this.captureTraceAction('natural-end');
        this.finalizeSession(true, 'completed');
        this.status = 'ended';
        this.playIntent = false;
        this.mediaRunning = false;
        if (this.durationSeconds > 0) {
          this.currentTimeSeconds = this.durationSeconds;
        }
        this.emitState();
        void this.handleNaturalTrackEnded(endedGeneration, endedRequest, traceAction);
        break;
      }
      case 'error':
        this.stopNativeInterpolation();
        this.finalizeSession(true, 'error');
        this.mediaRunning = false;
        this.playIntent = false;
        this.queueController.markCurrentPlaybackFailed();
        this.setErrorState(
          buildPlaybackErrorDetails({
            attemptId: this.currentAttemptId,
            stage: 'audio-decode',
            track: this.getCurrentTrack(),
            explicitCode: 'ERR_AUDIO_OUTPUT_INIT',
            explicitMessage: describeNativeErrorCode(event.data.code),
          }),
        );
        this.emitState();
        break;
      case 'outputModeChanged':
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Transition Config & Queue
  // ---------------------------------------------------------------------------

  setTransitionConfig(partial: Partial<PlaybackTransitionSettings>): void {
    const nextEnabled =
      typeof partial.enabled === 'boolean' ? partial.enabled : this.transitionConfig.enabled;
    const nextDuration =
      partial.durationSec && VALID_FADE_DURATIONS.has(partial.durationSec)
        ? partial.durationSec
        : this.transitionConfig.durationSec;

    this.transitionConfig = {
      enabled: nextEnabled,
      durationSec: nextDuration,
    };

    if (!nextEnabled) {
      this.cancelActiveFade(true);
    }
    this.syncNativePureAudioConflict();
    this.syncNativeDsp();
  }

  getTransitionConfig(): PlaybackTransitionSettings {
    return { ...this.transitionConfig };
  }

  syncTrackCatalog(tracks: TrackRecord[]): void {
    this.canNextDirty = true;
    const prevTrackIds = new Set(this.trackCatalog.keys());
    this.trackCatalog = new Map(tracks.map((t) => [t.id, t]));
    this.trackCatalogOrder = [...tracks];

    const removedIds: string[] = [];
    for (const prevId of prevTrackIds) {
      if (!this.trackCatalog.has(prevId)) {
        removedIds.push(prevId);
      }
    }
    if (removedIds.length > 0) {
      this.queueController.removeTracksFromQueue(removedIds);
    }

    // Refresh current track metadata if it was updated (e.g. marked missing or metadata override edited)
    if (this.currentTrackId) {
      const updated = this.trackCatalog.get(this.currentTrackId) ?? null;
      if (updated && updated.status === 'missing' && this.status === 'playing') {
        this.currentTrackSnapshot = updated;
        this.finalizeSession(true);
        this.cancelActiveFade(true);
        this.switchingTrack = true;
        this.audio.pause();
        this.switchingTrack = false;
        this.activeAudioSrc = null;
        this.queueController.markCurrentPlaybackFailed();
        this.setErrorState(
          buildPlaybackErrorDetails({
            attemptId: this.currentAttemptId || `pb-queue-${this.nowMs().toString(36)}`,
            stage: 'file-verify',
            track: updated,
            explicitCode: 'ERR_FILE_MISSING',
            isMissingFile: true,
          }),
        );
      } else if (updated) {
        this.currentTrackSnapshot = updated;
        this.recomputeTrackReplayGain(updated, false);
        this.emitDspState();
      }
    }
    this.emitState();
  }

  setQueue(tracks: TrackRecord[]): void {
    this.syncTrackCatalog(tracks);
    this.queueController.initializeIdleContext({
      contextId: 'engine-queue',
      label: 'Hàng đợi phát',
      kind: 'custom',
      trackIds: tracks.map((t) => t.id),
    });
  }

  getQueueState(): PlaybackQueueState {
    return this.queueController.getState();
  }

  getPlaybackControls(): PlaybackControlState {
    return this.queueController.getControls();
  }

  setShuffle(enabled: boolean): PlaybackControlState {
    return this.queueController.setShuffle(enabled);
  }

  toggleShuffle(): PlaybackControlState {
    return this.queueController.toggleShuffle();
  }

  setRepeatMode(mode: RepeatMode): PlaybackControlState {
    return this.queueController.setRepeatMode(mode);
  }

  cycleRepeatMode(): PlaybackControlState {
    return this.queueController.cycleRepeatMode();
  }

  setAutoNext(enabled: boolean): PlaybackControlState {
    return this.queueController.setAutoNext(enabled);
  }

  toggleAutoNext(): PlaybackControlState {
    return this.queueController.toggleAutoNext();
  }

  async playFromContext(
    context: PlaybackContextDescriptor,
    startTrackId?: string,
    shuffle?: boolean,
  ): Promise<void> {
    const traceAction = this.captureTraceAction('playFromContext');
    const entry = this.queueController.startContext({
      context,
      startTrackId,
      shuffle,
    });
    if (entry) {
      await this.playQueueEntry(entry, { fromAutoAdvance: false, traceAction });
    }
  }

  async play(trackId: string): Promise<void> {
    const traceAction = this.captureTraceAction('play');
    const fallbackContext: PlaybackContextDescriptor | undefined =
      this.queueController.getState().context ??
      (this.trackCatalogOrder.length > 0
        ? {
            contextId: 'library-default',
            label: 'Thư viện nhạc',
            kind: 'library',
            trackIds: this.trackCatalogOrder.map((t) => t.id),
          }
        : undefined);

    const entry = this.queueController.playTrackInCurrentOrNewContext(trackId, fallbackContext);
    await this.playQueueEntry(entry, { fromAutoAdvance: false, traceAction });
  }

  async playQueueEntry(
    entry: PlaybackQueueEntry,
    options: { fromAutoAdvance?: boolean; traceAction?: TraceActionStart; startPaused?: boolean } = {},
  ): Promise<void> {
    const fromAutoAdvance = Boolean(options.fromAutoAdvance);
    const traceAction = options.traceAction ?? this.captureTraceAction(fromAutoAdvance ? 'natural-end' : 'play');
    playbackTrace.add('track-request', {
      nextGeneration: this.playbackGeneration + 1,
      origin: this.queueController.getState().context?.kind ?? null,
      automatic: fromAutoAdvance,
    });
    this.explicitStopped = false;
    this.playIntent = !options.startPaused;
    const requestToken = ++this.playRequestSeq;
    this.playbackGeneration += 1;
    const generation = this.playbackGeneration;
    const attemptId = `pb-${requestToken}-${this.nowMs().toString(36)}`;
    this.currentAttemptFromAutoAdvance = fromAutoAdvance;
    this.currentAttemptStartedPlaying = false;
    this.mediaHasStarted = false;
    this.currentQueueEntryId = entry.queueEntryId;

    const isExternalTrack = Boolean(this.externalTrackResolver?.ownsTrackId(entry.trackId));
    this.beginTraceTransition(traceAction, isExternalTrack);
    const track = isExternalTrack
      ? this.externalTrackResolver!.getTrack(entry.trackId) ?? null
      : this.trackCatalog.get(entry.trackId) ?? null;
    if (!track) {
      if (this.onExternalEntryActivatedFn) {
        this.switchingTrack = true;
        this.audio.pause();
        this.switchingTrack = false;
        this.activeAudioSrc = null;
        this.traceMilestone('T3_prev_source_cancelled');
        this.currentTrackId = null;
        this.currentTrackSnapshot = null;
        this.status = 'idle';
        this.emitState();
        await this.onExternalEntryActivatedFn(entry);
        return;
      }
      this.currentTrackSnapshot = null;
      this.cancelActiveFade(true);
      this.currentAttemptId = attemptId;
      this.queueController.markCurrentPlaybackFailed();
      this.setErrorState(
        buildPlaybackErrorDetails({
          attemptId,
          stage: 'queue-lookup',
          track: null,
          explicitCode: 'ERR_FILE_MISSING',
          explicitMessage: 'Không tìm thấy bài hát trong danh sách thư viện.',
        }),
      );
      this.emitState();
      if (fromAutoAdvance) {
        await this.tryAutoAdvanceAfterFailure(requestToken, generation);
      }
      return;
    }

    if (track.status === 'missing') {
      this.currentTrackSnapshot = track;
      this.finalizeSession(true);
      this.cancelActiveFade(true);
      this.switchingTrack = true;
      this.audio.pause();
      this.switchingTrack = false;
      this.activeAudioSrc = null;
      this.traceMilestone('T3_prev_source_cancelled');
      this.currentTrackId = track.id;
      this.currentAttemptId = attemptId;
      this.queueController.markCurrentPlaybackFailed();
      this.setErrorState(
        buildPlaybackErrorDetails({
          attemptId,
          stage: 'file-verify',
          track,
          explicitCode: 'ERR_FILE_MISSING',
          explicitMessage: `File gốc không còn tồn tại: ${track.original_path}`,
          isMissingFile: true,
        }),
      );
      this.emitState();
      if (fromAutoAdvance) {
        await this.tryAutoAdvanceAfterFailure(requestToken, generation);
      }
      return;
    }

    const wasActivelyPlayingOtherTrack =
      this.currentTrackId !== null &&
      this.currentTrackId !== track.id &&
      this.status === 'playing' &&
      !this.audio.paused;

    // Close previous listening session before switching track
    if (this.activeSession && this.activeSession.track.id !== track.id) {
      this.finalizeSession(true);
    }

    // Cancel any previous fade so rapid Next/Prev never stacks timers
    this.cancelActiveFade(false);

    // Optional smooth Fade Out on the outgoing track before swapping audio.src
    const shouldFade =
      this.transitionConfig.enabled && !this.muted && this.volume > 0.005;
    if (shouldFade && wasActivelyPlayingOtherTrack) {
      const fadeOutMs = Math.max(60, Math.round(this.transitionConfig.durationSec * 450));
      const completed = await this.rampFadeMultiplier(this.currentFadeMultiplier, 0, fadeOutMs);
      if (!completed || requestToken !== this.playRequestSeq) {
        // A newer play/pause/seek interrupted us — never leave gain stuck at 0
        if (requestToken === this.playRequestSeq) {
          this.setFadeMultiplier(1);
        }
        return;
      }
    }

    // Stop outgoing audio cleanly so stale events from previous track cannot hijack the new attempt
    this.switchingTrack = true;
    this.audio.pause();
    this.switchingTrack = false;
    this.activeAudioSrc = null;
    this.mediaRunning = false;
    this.stopNativeInterpolation();
    if (this.activeTrackEngine === 'native') {
      await this.nativeAdapter.stop();
      if (requestToken !== this.playRequestSeq) {
        return;
      }
    }
    this.activeTrackEngine = 'existing';
    this.traceMilestone('T3_prev_source_cancelled');

    this.currentTrackId = track.id;
    this.currentTrackSnapshot = track;
    this.currentAttemptId = attemptId;
    this.status = 'loading';
    this.errorMessage = null;
    this.playbackError = null;
    this.currentTimeSeconds = 0;
    this.durationSeconds = track.duration_ms ? track.duration_ms / 1000 : 0;
    playbackTrace.add('track-resolved', { generation, remote: isExternalTrack });
    this.recomputeTrackReplayGain(track, true);
    this.emitState();
    this.emitDspState();
    this.schedulePredictiveAutoContinue();

    // Verify local source file on disk via Electron Main before streaming (skipped for remote tracks)
    if (!isExternalTrack && this.verifyTrackFn) {
      try {
        const check = await this.verifyTrackFn(track.id);
        if (requestToken !== this.playRequestSeq) {
          return;
        }
        if (!check.exists) {
          this.setFadeMultiplier(1);
          this.queueController.markCurrentPlaybackFailed();
          this.setErrorState(
            buildPlaybackErrorDetails({
              attemptId,
              stage: 'file-verify',
              track,
              explicitCode: 'ERR_FILE_MISSING',
              explicitMessage: check.reason ?? `File gốc không còn tồn tại: ${track.original_path}`,
              isMissingFile: true,
            }),
          );
          this.onTrackMissingFn?.(track.id);
          this.emitState();
          if (fromAutoAdvance) {
            await this.tryAutoAdvanceAfterFailure(requestToken, generation);
          }
          return;
        }
      } catch (error) {
        if (requestToken !== this.playRequestSeq) {
          return;
        }
        this.setFadeMultiplier(1);
        this.queueController.markCurrentPlaybackFailed();
        this.setErrorState(
          buildPlaybackErrorDetails({
            attemptId,
            stage: 'file-verify',
            track,
            thrownError: error,
            explicitMessage: `Lỗi kiểm tra file trước khi phát: ${error instanceof Error ? error.message : String(error)}`,
          }),
        );
        this.emitState();
        if (fromAutoAdvance) {
          await this.tryAutoAdvanceAfterFailure(requestToken, generation);
        }
        return;
      }
    }

    let mediaUrl: string;
    try {
      mediaUrl = isExternalTrack
        ? this.externalTrackResolver!.resolveMediaUrl(track.id)
        : buildTrackMediaUrl(track.id);
    } catch (error) {
      this.setFadeMultiplier(1);
      this.setErrorState(
        buildPlaybackErrorDetails({
          attemptId,
          stage: 'protocol-url',
          track,
          thrownError: error,
          explicitCode: 'ERR_FILE_ACCESS_DENIED',
          explicitMessage: error instanceof Error ? error.message : String(error),
        }),
      );
      this.emitState();
      return;
    }

    this.traceMilestone('T4_source_resolved');

    // NRC-03/04: Experimental Native Audio path (opt-in only; local P0 lossless tracks)
    if (this.nativeAdapter.getRequestedEngine() === 'native' && this.nativeAdapter.isBackendEnabled()) {
      const pureConflict = this.nativeAdapter.getSnapshot().pureAudioRequested
        ? this.computePureAudioConflict()
        : null;
      if (pureConflict) {
        this.nativeAdapter.setPureAudioConflict(pureConflict);
        this.nativeAdapter.markActiveEngine('existing', pureConflict);
      } else if (!isExternalTrack && !parseGdriveTrackId(track.id) && isNativeCandidateCodec(track)) {
        this.nativeAdapter.stageDspSettings(this.buildNaliDspPayload(track));
        const openRes = await this.nativeAdapter.openTrack(track.id, generation);
        if (requestToken !== this.playRequestSeq) {
          if (openRes.ok) {
            void this.nativeAdapter.stop();
          }
          return;
        }
        if (openRes.ok) {
          this.activeTrackEngine = 'native';
          this.nativeAdapter.markActiveEngine('native', null);
          if (openRes.result.durationSeconds !== null && openRes.result.durationSeconds > 0) {
            this.durationSeconds = openRes.result.durationSeconds;
          }
          if (options.startPaused) {
            this.status = 'paused';
            this.emitState();
            return;
          }
          const playRes = await this.nativeAdapter.play();
          if (requestToken !== this.playRequestSeq) {
            return;
          }
          if (playRes.ok) {
            this.status = 'playing';
            this.mediaRunning = true;
            this.errorMessage = null;
            this.playbackError = null;
            this.currentAttemptStartedPlaying = true;
            this.queueController.markCurrentPlaybackStarted();
            this.startOrResumeSession(track);
            this.startNativeInterpolation();
            this.emitState();
            return;
          }
          // Native play failed (e.g. exclusive device busy/format) -> report honestly, never fake bit-perfect
          this.activeTrackEngine = 'existing';
          this.nativeAdapter.markActiveEngine('existing', describeNativeErrorCode(playRes.code));
          this.queueController.markCurrentPlaybackFailed();
          this.setErrorState(
            buildPlaybackErrorDetails({
              attemptId,
              stage: 'play-start',
              track,
              explicitCode: 'ERR_AUDIO_OUTPUT_INIT',
              explicitMessage: describeNativeErrorCode(playRes.code),
            }),
          );
          this.emitState();
          if (fromAutoAdvance) {
            await this.tryAutoAdvanceAfterFailure(requestToken, generation);
          }
          return;
        } else if (
          openRes.code === 'UNSUPPORTED_FORMAT' ||
          openRes.code === 'SOURCE_NOT_LOCAL' ||
          openRes.code === 'DISABLED'
        ) {
          this.nativeAdapter.markActiveEngine('existing', describeNativeErrorCode(openRes.code));
        } else {
          this.nativeAdapter.markActiveEngine('existing', describeNativeErrorCode(openRes.code));
          this.queueController.markCurrentPlaybackFailed();
          this.setErrorState(
            buildPlaybackErrorDetails({
              attemptId,
              stage: 'audio-decode',
              track,
              explicitCode: 'ERR_AUDIO_DECODE',
              explicitMessage: describeNativeErrorCode(openRes.code),
            }),
          );
          this.emitState();
          if (fromAutoAdvance) {
            await this.tryAutoAdvanceAfterFailure(requestToken, generation);
          }
          return;
        }
      } else {
        this.nativeAdapter.markActiveEngine(
          'existing',
          isExternalTrack
            ? 'Native Audio chỉ hỗ trợ nguồn cục bộ; dùng Existing Engine cho Connect.'
            : `Định dạng ${track.codec || 'này'} dùng Existing Engine.`,
        );
      }
    }

    // Lazily initialize Web Audio DSP on user-initiated playback when Web Audio is available
    if (this.dsp.canInitialize()) {
      await this.ensureDspReady();
      if (requestToken !== this.playRequestSeq) {
        return;
      }
    }

    // Prepare incoming fade multiplier: 0 for smooth Fade In, or 1.0 full gain
    const shouldFadeIn =
      this.transitionConfig.enabled && !this.muted && this.volume > 0.005;
    this.setFadeMultiplier(shouldFadeIn ? 0 : 1);
    this.activeAudioSrc = mediaUrl;
    this.audio.src = mediaUrl;
    this.attachTraceMedia();
    this.audio.load();

    if (options.startPaused) {
      this.setFadeMultiplier(1);
      this.status = 'paused';
      this.emitState();
      return;
    }

    this.inAudioPlayCall = true;
    try {
      await this.audio.play();
      this.inAudioPlayCall = false;
      if (requestToken !== this.playRequestSeq) {
        return;
      }
      if (this.dsp.isActive()) {
        await this.dsp.resumeIfSuspended();
        if (requestToken !== this.playRequestSeq) return;
        this.emitDspState();
      }
      if (this.status === 'loading') {
        this.status = 'playing';
        this.errorMessage = null;
        this.playbackError = null;
        this.currentAttemptStartedPlaying = true;
        this.queueController.markCurrentPlaybackStarted();
        this.startOrResumeSession(track);
        this.emitState();
      }

      if (shouldFadeIn) {
        const fadeInMs = Math.max(80, Math.round(this.transitionConfig.durationSec * 550));
        void this.rampFadeMultiplier(0, 1, fadeInMs).then((done) => {
          if (done && requestToken === this.playRequestSeq) {
            this.setFadeMultiplier(1);
          }
        });
      } else {
        this.setFadeMultiplier(1);
      }
    } catch (error) {
      this.inAudioPlayCall = false;
      this.cancelActiveFade(true);
      if (requestToken !== this.playRequestSeq) {
        return;
      }
      // AbortError happens naturally when user rapidly switches tracks
      if (error instanceof Error && error.name === 'AbortError') {
        return;
      }
      this.queueController.markCurrentPlaybackFailed();
      // Preserve richer MediaError classification if audio 'error' event already fired for this attempt
      if (this.lastLoggedFailureAttemptId !== attemptId || !this.playbackError) {
        this.setErrorState(
          buildPlaybackErrorDetails({
            attemptId,
            stage: this.audio.error ? 'audio-decode' : 'play-start',
            track,
            mediaError: this.audio.error as MediaErrorContext | null,
            thrownError: error,
          }),
        );
        this.emitState();
      }
      if (fromAutoAdvance) {
        await this.tryAutoAdvanceAfterFailure(requestToken, generation);
      }
    }
  }

  pauseSilently(preservePlayIntent = false): void {
    if (!preservePlayIntent) this.playIntent = false;
    this.mediaRunning = false;
    this.playRequestSeq += 1;
    this.cancelActiveFade(true);
    this.pauseSessionSegment(true);
    this.stopNativeInterpolation();
    if (this.activeTrackEngine === 'native') {
      void this.nativeAdapter.pause();
    } else {
      this.switchingTrack = true;
      this.audio.pause();
      this.switchingTrack = false;
      this.activeAudioSrc = null;
    }
    if (this.status === 'playing' || this.status === 'loading') {
      this.status = 'paused';
    }
    this.emitState();
  }

  pause(): void {
    if (!this.currentTrackId) {
      return;
    }
    this.playIntent = false;
    this.mediaRunning = false;
    this.playRequestSeq += 1;
    this.cancelActiveFade(true);
    this.pauseSessionSegment(true);
    this.stopNativeInterpolation();
    if (this.activeTrackEngine === 'native') {
      void this.nativeAdapter.pause();
    } else {
      this.audio.pause();
    }
    if (this.status === 'playing' || this.status === 'loading') {
      this.status = 'paused';
    }
    this.emitState();
  }

  stop(reason: 'user-stop' | 'sleep-timer' = 'user-stop'): void {
    playbackTrace.add('stop', { reason });
    this.explicitStopped = true;
    this.playIntent = false;
    this.mediaRunning = false;
    this.playRequestSeq += 1;
    this.playbackGeneration += 1;
    this.cancelActiveFade(true);
    this.finalizeSession(true);
    this.stopNativeInterpolation();
    if (this.activeTrackEngine === 'native') {
      void this.nativeAdapter.stop();
    } else {
      this.switchingTrack = true;
      this.audio.pause();
      this.switchingTrack = false;
      try {
        this.audio.currentTime = 0;
      } catch {
        // Ignore on mocks
      }
    }
    this.currentTimeSeconds = 0;
    if (this.currentTrackId) {
      this.status = 'ended';
      this.emitState();
    }
  }

  async resume(): Promise<void> {
    if (!this.currentTrackId) {
      const queueState = this.queueController.getState();
      if (queueState.currentEntry && this.trackCatalog.has(queueState.currentEntry.trackId)) {
        await this.playQueueEntry(queueState.currentEntry, { fromAutoAdvance: false });
        return;
      }
      const firstPlayable = this.trackCatalogOrder.find((t) => t.status === 'available');
      if (firstPlayable) {
        await this.play(firstPlayable.id);
      }
      return;
    }

    if (this.status === 'error') {
      await this.play(this.currentTrackId);
      return;
    }

    if (this.activeTrackEngine === 'native') {
      this.explicitStopped = false;
      this.playIntent = true;
      const requestToken = ++this.playRequestSeq;
      if (this.status === 'ended') {
        const entry = this.queueController.getState().currentEntry;
        if (entry) {
          await this.playQueueEntry(entry, { fromAutoAdvance: false });
        }
        return;
      }
      const res = await this.nativeAdapter.resume();
      if (requestToken !== this.playRequestSeq) return;
      if (res.ok) {
        this.status = 'playing';
        this.mediaRunning = true;
        this.errorMessage = null;
        this.playbackError = null;
        this.currentAttemptStartedPlaying = true;
        this.queueController.markCurrentPlaybackStarted();
        const current = this.getCurrentTrack();
        if (current) this.startOrResumeSession(current);
        this.startNativeInterpolation();
        this.emitState();
      } else {
        this.queueController.markCurrentPlaybackFailed();
        this.setErrorState(
          buildPlaybackErrorDetails({
            attemptId: this.currentAttemptId,
            stage: 'play-start',
            track: this.getCurrentTrack(),
            explicitCode: 'ERR_AUDIO_OUTPUT_INIT',
            explicitMessage: describeNativeErrorCode(res.code),
          }),
        );
        this.emitState();
      }
      return;
    }

    if (!this.activeAudioSrc) {
      const entry = this.queueController.getState().currentEntry;
      const canPlayRestored =
        entry?.trackId === this.currentTrackId &&
        (this.isLocalTrackPlayable(entry.trackId) ||
          Boolean(this.externalTrackResolver?.ownsTrackId(entry.trackId)));
      if (canPlayRestored && entry) {
        const resumeAtSeconds = this.currentTimeSeconds;
        await this.playQueueEntry(entry, { fromAutoAdvance: false });
        if (
          resumeAtSeconds > 0 &&
          this.currentTrackId === entry.trackId &&
          (this.status === 'playing' || this.status === 'paused')
        ) {
          this.seek(resumeAtSeconds);
        }
      }
      return;
    }
    this.explicitStopped = false;
    this.playIntent = true;
    if (this.status === 'ended') {
      this.finalizeSession(true);
      this.playbackGeneration += 1;
      this.audio.currentTime = 0;
      this.currentTimeSeconds = 0;
    }

    this.cancelActiveFade(true);
    const requestToken = ++this.playRequestSeq;
    this.mediaRunning = false;
    this.emitState();

    if (this.dsp.canInitialize()) {
      await this.ensureDspReady();
      if (requestToken !== this.playRequestSeq) {
        return;
      }
    }

    try {
      this.inAudioPlayCall = true;
      await this.audio.play();
      this.inAudioPlayCall = false;
      if (requestToken !== this.playRequestSeq) {
        return;
      }
      if (this.dsp.isActive()) {
        await this.dsp.resumeIfSuspended();
        if (requestToken !== this.playRequestSeq) return;
        this.emitDspState();
      }
      this.status = 'playing';
      this.errorMessage = null;
      this.playbackError = null;
      this.currentAttemptStartedPlaying = true;
      this.queueController.markCurrentPlaybackStarted();
      const current = this.getCurrentTrack();
      if (current) {
        this.startOrResumeSession(current);
      }
      this.emitState();
    } catch (error) {
      this.inAudioPlayCall = false;
      this.setFadeMultiplier(1);
      if (requestToken !== this.playRequestSeq) {
        return;
      }
      this.queueController.markCurrentPlaybackFailed();
      this.setErrorState(
        buildPlaybackErrorDetails({
          attemptId: this.currentAttemptId,
          stage: 'play-start',
          track: this.getCurrentTrack(),
          mediaError: this.audio.error as MediaErrorContext | null,
          thrownError: error,
        }),
      );
      this.emitState();
    }
  }

  /**
   * Seeks directly to a valid timestamp in seconds without reloading audio.src.
   * Does NOT add seek-skipped time to listening statistics.
   */
  seek(seconds: number): void {
    if (!this.currentTrackId || (this.activeTrackEngine !== 'native' && !this.audio.src)) {
      return;
    }

    const effectiveDuration =
      this.activeTrackEngine === 'native'
        ? this.durationSeconds
        : Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? this.audio.duration
          : this.durationSeconds;

    if (effectiveDuration <= 0) {
      return;
    }

    // If user seeks while fading, immediately restore full fade gain (1.0)
    this.cancelActiveFade(true);

    // Close active listening interval during seek; reopened upon seeked / seekCompleted
    if (this.activeSession) {
      this.pauseSessionSegment(false);
      if (this.activeTrackEngine === 'native') {
        this.activeSession.seekCount += 1;
      }
    }

    const target = clamp(seconds, 0, effectiveDuration);
    if (this.activeTrackEngine === 'native') {
      this.currentTimeSeconds = target;
      if (this.status === 'ended' && target < effectiveDuration) {
        this.status = 'paused';
      }
      this.emitState();
      void this.nativeAdapter.seek(target);
      return;
    }

    this.mediaRunning = false;
    this.audio.currentTime = target;
    this.currentTimeSeconds = target;

    if (this.status === 'ended' && target < effectiveDuration) {
      this.playbackGeneration += 1;
      this.status = 'paused';
    }

    this.emitState();
  }

  async next(): Promise<void> {
    const traceAction = this.captureTraceAction('next');
    playbackTrace.add('transport-action', { action: 'next', generation: this.playbackGeneration });
    const startPaused = this.status === 'paused' || (!this.playIntent && this.status !== 'playing');
    const advanced = this.queueController.advanceManualNext();
    if (advanced.status === 'ok') {
      await this.playQueueEntry(advanced.entry, { traceAction, startPaused });
      this.schedulePredictiveAutoContinue();
    }
  }

  private schedulePredictiveAutoContinue(): void {
    if (!this.autoContinueEnabled || !this.currentTrackId || this.explicitStopped) {
      return;
    }
    const qState = this.queueController.getState();
    const controls = qState.controls;
    if (
      !controls.autoNextEnabled ||
      controls.repeatMode === 'one' ||
      controls.repeatMode === 'all' ||
      this.queueController.isClearUpcomingSuppressed() ||
      qState.context?.autoContinueSuppressed ||
      qState.context?.libraryScope?.closed ||
      this.shouldBlockAutoContinueFn?.()
    ) {
      return;
    }
    if (qState.upcoming.length >= 5) {
      return;
    }
    const anchorTrackId = this.currentTrackId;
    const reqSeq = this.playRequestSeq;
    const gen = this.playbackGeneration;
    const recentIds = qState.history.slice(-15).map((e) => e.trackId);
    const request: AutoContinueRequest = {
      lastTrackId: anchorTrackId,
      lastContext: qState.context,
      shuffleEnabled: controls.shuffleEnabled,
      recentTrackIds: recentIds.includes(anchorTrackId) ? recentIds : [...recentIds, anchorTrackId],
    };
    const isExternal = Boolean(this.externalTrackResolver?.ownsTrackId(anchorTrackId));
    const planPromise = isExternal
      ? Promise.resolve(this.externalTrackResolver?.resolveAutoContinue?.(request))
      : Promise.resolve(this.autoContinueResolver?.(request));

    void planPromise
      .then((plan) => {
        if (
          reqSeq !== this.playRequestSeq ||
          gen !== this.playbackGeneration ||
          !this.autoContinueEnabled ||
          this.explicitStopped ||
          !plan ||
          plan.context.trackIds.length === 0
        ) {
          return;
        }
        const ordered = plan.startTrackId
          ? [plan.startTrackId, ...plan.context.trackIds.filter((id) => id !== plan.startTrackId)]
          : plan.context.trackIds;
        this.queueController.appendPreparedRecommendations(ordered, plan.context.contextId, 8);
      })
      .catch(() => {});
  }

  async previous(): Promise<void> {
    const traceAction = this.captureTraceAction('previous');
    playbackTrace.add('transport-action', { action: 'previous', generation: this.playbackGeneration });
    // Standard desktop player behavior: restart current track if past 3 seconds
    if (this.currentTrackId && this.currentTimeSeconds > 3) {
      this.seek(0);
      return;
    }

    const startPaused = this.status === 'paused' || (!this.playIntent && this.status !== 'playing');
    const prevEntry = this.queueController.advanceManualPrevious();
    if (prevEntry) {
      await this.playQueueEntry(prevEntry, { traceAction, startPaused });
      return;
    }

    if (this.currentTrackId && this.currentTimeSeconds > 0) {
      this.seek(0);
    }
  }

  /**
   * Restores a durable listening session in paused state without starting playback,
   * creating network streams, or recording fake listening statistics.
   */
  restorePausedSession(options: {
    track: TrackRecord | null;
    positionSeconds: number;
    durationSeconds: number;
    unavailableMessage?: string | null;
  }): void {
    this.explicitStopped = false;
    this.playIntent = false;
    this.mediaRunning = false;
    this.playRequestSeq += 1;
    this.playbackGeneration += 1;
    this.cancelActiveFade(true);
    this.switchingTrack = true;
    this.audio.pause();
    this.switchingTrack = false;
    this.activeAudioSrc = null;

    const queueCurrent = this.queueController.getState().currentEntry;
    const targetTrackId = options.track?.id ?? queueCurrent?.trackId ?? null;
    if (!targetTrackId) {
      this.currentTrackId = null;
      this.currentTrackSnapshot = null;
      this.status = 'idle';
      this.currentTimeSeconds = 0;
      this.durationSeconds = 0;
      this.errorMessage = options.unavailableMessage ?? null;
      this.playbackError = null;
      this.emitState();
      return;
    }

    const trackDuration = options.track?.duration_ms ? options.track.duration_ms / 1000 : 0;
    const effectiveDuration =
      Number.isFinite(options.durationSeconds) && options.durationSeconds > 0
        ? options.durationSeconds
        : trackDuration;
    const safePos =
      Number.isFinite(options.positionSeconds) && options.positionSeconds >= 0
        ? effectiveDuration > 0
          ? Math.min(options.positionSeconds, effectiveDuration)
          : 0
        : 0;

    this.currentTrackId = targetTrackId;
    this.currentTrackSnapshot = options.track;
    this.currentTimeSeconds = safePos;
    this.durationSeconds = effectiveDuration;
    this.status = 'paused';
    this.errorMessage = options.unavailableMessage ?? null;
    this.playbackError = null;
    if (options.track) {
      this.recomputeTrackReplayGain(options.track, false);
    }
    this.emitState();
    this.emitDspState();
    this.schedulePredictiveAutoContinue();
  }

  setVolume(value: number): void {
    const clamped = clamp(value, 0, 1);
    this.cancelActiveFade(true);
    this.volume = clamped;

    if (clamped > 0 && this.muted) {
      this.muted = false;
    }

    if (this.dsp.isActive() || this.dsp.isSourceBound()) {
      this.audio.volume = 1;
      this.audio.muted = false;
      this.dsp.setUserVolume(this.volume, false);
      this.dsp.setMuted(this.muted, false);
    } else {
      this.audio.muted = this.muted;
      this.applyDirectAudioGain();
    }

    this.syncNativeDsp();
    this.emitState();
  }

  toggleMute(): void {
    this.muted = !this.muted;

    if (this.dsp.isActive() || this.dsp.isSourceBound()) {
      this.audio.volume = 1;
      this.audio.muted = false;
      this.dsp.setMuted(this.muted, false);
    } else {
      this.audio.muted = this.muted;
      if (!this.muted && !this.activeFadeTimer) {
        this.applyDirectAudioGain();
      }
    }

    this.syncNativeDsp();
    this.emitState();
  }

  getPlaybackState(): PlaybackState {
    return this.cachedSnapshot;
  }

  getCorePlaybackState(): PlaybackState {
    return this.cachedCoreSnapshot;
  }

  subscribe(listener: (state: PlaybackState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeCore(listener: (state: PlaybackState) => void): () => void {
    this.coreListeners.add(listener);
    return () => {
      this.coreListeners.delete(listener);
    };
  }

  // ---------------------------------------------------------------------------
  // Gain & Fade Engine Helpers (Unified DSP AudioParam + Direct Path)
  // ---------------------------------------------------------------------------

  private recomputeTrackReplayGain(track: TrackRecord | null, immediate: boolean): void {
    const meta = extractTrackReplayGainMeta(track);
    this.activeReplayGain = computeReplayGainMultiplier(this.replayGainSettings, meta);
    this.dsp.setReplayGain(this.replayGainSettings, this.activeReplayGain, immediate);
    if (!this.dsp.isActive()) {
      this.applyDirectAudioGain();
    }
  }

  private applyDirectAudioGain(): void {
    // In Direct Path (no DSP), audio.volume is clamped to 0..1; ReplayGain attenuation applies safely.
    const directRg = this.activeReplayGain.applied
      ? clamp(this.activeReplayGain.linearGain, 0.063, 1)
      : 1;
    this.audio.volume = clamp(this.volume * this.currentFadeMultiplier * directRg, 0, 1);
  }

  private setFadeMultiplier(multiplier: number): void {
    this.currentFadeMultiplier = clamp(multiplier, 0, 1);
    if (this.dsp.isActive()) {
      this.dsp.setFadeGainImmediate(this.currentFadeMultiplier);
    } else {
      this.applyDirectAudioGain();
    }
  }

  private cancelActiveFade(restoreFullGain: boolean): void {
    this.fadeToken += 1;
    if (this.activeFadeTimer !== null) {
      clearInterval(this.activeFadeTimer);
      this.activeFadeTimer = null;
    }
    if (this.activeFadeTimeout !== null) {
      clearTimeout(this.activeFadeTimeout);
      this.activeFadeTimeout = null;
    }
    const pendingResolve = this.activeFadeResolve;
    this.activeFadeResolve = null;
    if (pendingResolve) {
      pendingResolve(false);
    }
    if (restoreFullGain) {
      this.setFadeMultiplier(1);
    }
  }

  private rampFadeMultiplier(
    fromMultiplier: number,
    toMultiplier: number,
    durationMs: number,
  ): Promise<boolean> {
    this.cancelActiveFade(false);
    const token = this.fadeToken;
    const startMul = clamp(fromMultiplier, 0, 1);
    const targetMul = clamp(toMultiplier, 0, 1);

    if (durationMs <= this.fadeStepMs || Math.abs(targetMul - startMul) < 0.002) {
      this.setFadeMultiplier(targetMul);
      return Promise.resolve(true);
    }

    // DSP Path: use native sample-accurate Web Audio AudioParam ramp on fadeGainNode
    if (this.dsp.isActive()) {
      this.currentFadeMultiplier = startMul;
      this.dsp.scheduleFadeRamp(startMul, targetMul, durationMs / 1000);
      return new Promise<boolean>((resolve) => {
        let settled = false;
        const settle = (completed: boolean) => {
          if (settled) {
            return;
          }
          settled = true;
          if (this.activeFadeTimeout !== null) {
            clearTimeout(this.activeFadeTimeout);
            this.activeFadeTimeout = null;
          }
          if (this.activeFadeResolve === settle) {
            this.activeFadeResolve = null;
          }
          resolve(completed);
        };

        this.activeFadeResolve = settle;
        this.activeFadeTimeout = setTimeout(() => {
          this.activeFadeTimeout = null;
          if (token !== this.fadeToken) {
            settle(false);
            return;
          }
          this.currentFadeMultiplier = targetMul;
          this.dsp.setFadeGainImmediate(targetMul);
          settle(true);
        }, durationMs);
      });
    }

    // Direct Path fallback: smooth stepped ease-in-out on audio.volume
    const startTime = this.nowMs();
    this.setFadeMultiplier(startMul);

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const settle = (completed: boolean) => {
        if (settled) {
          return;
        }
        settled = true;
        if (this.activeFadeTimer !== null) {
          clearInterval(this.activeFadeTimer);
          this.activeFadeTimer = null;
        }
        if (this.activeFadeResolve === settle) {
          this.activeFadeResolve = null;
        }
        resolve(completed);
      };

      this.activeFadeResolve = settle;
      this.activeFadeTimer = setInterval(() => {
        if (token !== this.fadeToken) {
          settle(false);
          return;
        }
        const elapsed = Math.max(0, this.nowMs() - startTime);
        const progress = Math.min(1, elapsed / durationMs);
        const eased =
          progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;

        const nextMul = clamp(startMul + (targetMul - startMul) * eased, 0, 1);
        this.setFadeMultiplier(nextMul);

        if (progress >= 1) {
          this.setFadeMultiplier(targetMul);
          settle(true);
        }
      }, this.fadeStepMs);
    });
  }

  private emitDspState(): void {
    this.cachedDspSnapshot = this.dsp.getRuntimeSnapshot();
    for (const listener of this.dspListeners) {
      listener(this.cachedDspSnapshot);
    }
  }

  // ---------------------------------------------------------------------------
  // Active Listening Session Tracking (Real SQLite Stats & v11 Events)
  // ---------------------------------------------------------------------------

  isPrivateListeningEnabled(): boolean {
    return this.privateListeningEnabled;
  }

  setPrivateListeningEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (next === this.privateListeningEnabled) {
      return;
    }
    if (next) {
      this.finalizeSession(true, 'private-mode');
      this.privateListeningEnabled = true;
      return;
    }
    this.privateListeningEnabled = false;
    if (this.status === 'playing' && this.mediaRunning) {
      const current = this.getCurrentTrack();
      if (current) {
        this.startOrResumeSession(current);
      }
    }
  }

  private resolveTrackSourceType(track: TrackRecord): ListeningSourceType {
    if (track.id.startsWith('gdrive:')) {
      return 'gdrive';
    }
    if (this.externalTrackResolver?.ownsTrackId(track.id)) {
      return this.externalTrackResolver.getSourceType?.(track.id) ?? 'lan';
    }
    if (track.original_path && track.original_path.trim().length > 0) {
      return 'local';
    }
    return 'unknown';
  }

  private startOrResumeSession(track: TrackRecord): void {
    if (this.privateListeningEnabled) {
      return;
    }
    const now = this.nowMs();
    if (!this.activeSession || this.activeSession.track.id !== track.id) {
      if (this.activeSession) {
        this.finalizeSession(true, 'user-select');
      }
      if (this.lastEndedTrackId === track.id) {
        this.consecutiveRepeatCount += 1;
      } else {
        this.consecutiveRepeatCount = 0;
      }
      const sourceType = this.resolveTrackSourceType(track);
      const uniqueSuffix = Math.random().toString(36).slice(2, 8);
      const eventId = `le-${sourceType}-${now}-${uniqueSuffix}`;
      this.activeSession = {
        sessionId: eventId,
        eventId,
        track,
        sourceType,
        startedAtMs: now,
        lastEndedAtMs: now,
        accumulatedMs: 0,
        activeSegmentStartMs: now,
        intervals: [],
        lastFlushedMs: 0,
        seekCount: 0,
        repeatCount: this.consecutiveRepeatCount,
      };
      return;
    }

    if (this.activeSession.activeSegmentStartMs === null) {
      this.activeSession.activeSegmentStartMs = now;
    }
  }

  private pauseSessionSegment(
    flushCheckpoint: boolean,
    isFinalizing = false,
    skipReason: ListeningSkipReason = null,
  ): void {
    if (!this.activeSession) {
      return;
    }
    const now = this.nowMs();
    if (this.activeSession.activeSegmentStartMs !== null) {
      const delta = Math.max(0, now - this.activeSession.activeSegmentStartMs);
      if (delta > 0) {
        this.activeSession.accumulatedMs += delta;
        this.activeSession.intervals.push({
          startMs: this.activeSession.activeSegmentStartMs,
          endMs: now,
        });
      }
      this.activeSession.activeSegmentStartMs = null;
      this.activeSession.lastEndedAtMs = now;
    }

    if (flushCheckpoint) {
      this.emitSessionCheckpoint(true, isFinalizing, skipReason);
    }
  }

  private finalizeSession(
    flushCheckpoint: boolean,
    skipReason: ListeningSkipReason = null,
  ): void {
    if (!this.activeSession) {
      return;
    }
    this.lastEndedTrackId =
      skipReason === 'completed' ? this.activeSession.track.id : null;
    this.pauseSessionSegment(flushCheckpoint, true, skipReason);
    this.activeSession = null;
  }

  private emitSessionCheckpoint(
    force = false,
    isFinalized = false,
    skipReason: ListeningSkipReason = null,
  ): void {
    if (this.privateListeningEnabled || !this.activeSession) {
      return;
    }
    if (!this.onSessionCheckpointFn && !this.onListeningEventFn) {
      return;
    }
    const now = this.nowMs();
    let totalMs = this.activeSession.accumulatedMs;
    const intervals = [...this.activeSession.intervals];
    if (this.activeSession.activeSegmentStartMs !== null) {
      const delta = Math.max(0, now - this.activeSession.activeSegmentStartMs);
      if (delta > 0) {
        totalMs += delta;
        intervals.push({
          startMs: this.activeSession.activeSegmentStartMs,
          endMs: now,
        });
      }
    }

    const roundedTotalMs = Math.round(totalMs);
    if (roundedTotalMs <= 0) {
      return;
    }
    if (!force) {
      if (roundedTotalMs < 1000) {
        return;
      }
      if (roundedTotalMs - this.activeSession.lastFlushedMs < 15_000) {
        return;
      }
    }

    this.activeSession.lastFlushedMs = roundedTotalMs;
    const durationMs =
      this.activeSession.track.duration_ms ??
      (this.durationSeconds > 0 ? Math.round(this.durationSeconds * 1000) : null);

    if (this.onSessionCheckpointFn && this.activeSession.sourceType === 'local') {
      this.onSessionCheckpointFn({
        sessionId: this.activeSession.sessionId,
        trackId: this.activeSession.track.id,
        trackTitle: this.activeSession.track.title,
        artist: this.activeSession.track.artist,
        album: this.activeSession.track.album,
        durationMs,
        startedAtMs: this.activeSession.startedAtMs,
        endedAtMs: Math.max(this.activeSession.startedAtMs, now),
        listenedMs: roundedTotalMs,
        activeIntervals: intervals,
      });
    }

    if (this.onListeningEventFn) {
      const engine: ListeningPlaybackEngine =
        this.activeTrackEngine === 'native' ? 'native' : 'webaudio';
      const nativeSnap = engine === 'native' ? this.nativeAdapter.getSnapshot() : null;
      const sig = nativeSnap?.signalPath ?? null;
      const resolvedNativeMode = sig?.activeOutputMode ?? null;
      const outputMode: ListeningOutputMode =
        engine === 'native'
          ? resolvedNativeMode === 'exclusive'
            ? 'wasapi-exclusive'
            : resolvedNativeMode === 'shared'
              ? 'wasapi-shared'
              : 'unknown'
          : 'webaudio-shared';
      const resolvedNativeDeviceName =
        engine === 'native' && sig?.deviceId
          ? (nativeSnap?.outputDevices.find((d) => d.id === sig.deviceId)?.name ?? sig.deviceId)
          : null;
      const nativeBitPerfect =
        engine === 'native' && sig?.verification
          ? sig.verification.includes('HARDWARE_OUTPUT_VERIFIED')
            ? true
            : sig.verification.includes('BIT_PERFECT_UNAVAILABLE')
              ? false
              : null
          : null;
      const controls = this.queueController.getControls();

      this.onListeningEventFn({
        eventId: this.activeSession.eventId,
        playbackSessionId: this.activeSession.sessionId,
        deviceId: 'windows-desktop',
        canonicalTrackId: this.activeSession.track.id,
        sourceTrackId: this.activeSession.track.id,
        sourceType: this.activeSession.sourceType,
        trackTitle: this.activeSession.track.title,
        artist: this.activeSession.track.artist,
        album: this.activeSession.track.album,
        genre: null,
        releaseYear: this.activeSession.track.year ?? null,
        startedAtMs: this.activeSession.startedAtMs,
        endedAtMs: Math.max(this.activeSession.startedAtMs, now),
        actualListenedMs: roundedTotalMs,
        trackDurationMs: durationMs,
        skipReason,
        seekCount: this.activeSession.seekCount,
        repeatCount: this.activeSession.repeatCount,
        shuffleActive: controls.shuffleEnabled,
        tzOffsetMin: -new Date(this.activeSession.startedAtMs).getTimezoneOffset(),
        activeIntervals: intervals,
        sourceCodec: this.activeSession.track.codec ?? null,
        sourceContainer: this.activeSession.track.container ?? null,
        sourceSampleRateHz: this.activeSession.track.sample_rate_hz ?? null,
        sourceBitDepth: this.activeSession.track.bit_depth ?? null,
        sourceChannels: sig?.pcm?.channels ?? null,
        playbackEngine: engine,
        outputMode,
        outputSampleRateHz:
          engine === 'native' ? (sig?.outputFormat?.sampleRateHz ?? null) : null,
        outputBitDepth:
          engine === 'native' ? (sig?.outputFormat?.validBits ?? null) : null,
        outputDeviceName: resolvedNativeDeviceName,
        dspActive:
          engine === 'native'
            ? !(sig?.dspBypassed ?? nativeSnap?.pureAudioRequested ?? false)
            : this.dsp.isActive(),
        bitPerfectVerified: nativeBitPerfect,
        isFinalized,
      });
    }
  }

  private setErrorState(details: PlaybackErrorDetails): void {
    this.mediaRunning = false;
    this.status = 'error';
    this.errorMessage = details.summary;
    this.playbackError = details;
    if (this.lastLoggedFailureAttemptId !== details.attemptId) {
      this.lastLoggedFailureAttemptId = details.attemptId;
      this.onDiagnosticFn?.({
        level: 'error',
        scope: 'audio-engine',
        code: details.code,
        stage: details.stage,
        attemptId: details.attemptId,
        message: `${details.summary}${details.trackTitle ? ` (${details.trackTitle})` : ''}`,
        detail: details.technicalDetail,
      });
    }
  }

  private bindAudioEvents(): void {
    for (const event of ['loadedmetadata', 'canplay', 'playing', 'waiting', 'stalled',
      'seeking', 'seeked', 'pause', 'ended', 'error', 'timeupdate']) {
      this.audio.addEventListener(event, () => this.traceMedia(event));
    }
    this.audio.addEventListener('loadedmetadata', () => {
      if (!this.hasCurrentMedia()) {
        return;
      }
      if (Number.isFinite(this.audio.duration) && this.audio.duration >= 0) {
        this.durationSeconds = this.audio.duration;
      }
      this.traceMediaMilestone('T10_media_ready', 'loadedmetadata');
      this.emitState();
    });

    this.audio.addEventListener('canplay', () => {
      this.traceMediaMilestone('T10_media_ready', 'canplay');
    });

    this.audio.addEventListener('timeupdate', () => {
      if (!this.hasCurrentMedia()) {
        return;
      }
      const nextTime = this.audio.currentTime;
      if (Number.isFinite(nextTime)) {
        const advancing = nextTime > this.currentTimeSeconds + 0.0005;
        if (!advancing && Math.abs(nextTime - this.currentTimeSeconds) < 0.0005 && this.status !== 'playing') {
          return;
        }
        this.currentTimeSeconds = nextTime;
        if (advancing && !this.mediaRunning && this.canConfirmMediaPlaying() &&
            (this.audio.readyState ?? 0) >= 2) {
          this.markMediaPlaying();
          this.traceMediaMilestone('T12_time_advancing', 'timeupdate');
          return;
        }
        if (advancing && this.canConfirmMediaPlaying()) {
          this.traceMediaMilestone('T12_time_advancing', 'timeupdate');
        }
        if (this.status === 'playing' && this.activeSession) {
          this.emitSessionCheckpoint(false);
        }
        this.emitState();
      }
    });

    this.audio.addEventListener('playing', () => {
      if (!this.canConfirmMediaPlaying()) return;
      this.markMediaPlaying();
      this.traceMediaMilestone('T11_playing_event', 'playing');
    });

    this.audio.addEventListener('seeking', () => {
      if (!this.activeAudioSrc || !this.audio.seeking) return;
      this.pauseSessionSegment(false);
      if (this.activeSession) {
        this.activeSession.seekCount += 1;
      }
      this.mediaRunning = false;
      this.emitState();
    });
    this.audio.addEventListener('seeked', () => {
      if (this.activeAudioSrc) {
        if (this.status === 'playing' && !this.audio.paused && this.canConfirmMediaPlaying()) {
          const current = this.getCurrentTrack();
          if (current) this.startOrResumeSession(current);
        }
        this.emitState();
      }
    });

    this.audio.addEventListener('pause', () => {
      if (!this.hasCurrentMedia() || !this.audio.paused) {
        return;
      }
      this.pauseSessionSegment(true);
      this.mediaRunning = false;
      if (this.status === 'playing' || this.status === 'loading') {
        this.status = this.playIntent ? 'loading' : 'paused';
        this.emitState();
      }
    });

    this.audio.addEventListener('waiting', () => {
      if (!this.hasCurrentMedia() || this.audio.paused || (this.audio.readyState ?? 0) >= 3) {
        return;
      }
      // Buffering MUST NOT count as active listening time
      this.pauseSessionSegment(false);
      this.mediaRunning = false;
      if (this.currentTrackId && this.status !== 'paused' && this.status !== 'error') {
        this.status = 'loading';
        this.emitState();
      }
    });

    this.audio.addEventListener('ended', () => {
      if (!this.hasCurrentMedia() || !this.audio.ended || !this.playIntent || this.status === 'error') {
        return;
      }
      if (this.endedHandledGeneration === this.playbackGeneration) {
        return;
      }
      this.endedHandledGeneration = this.playbackGeneration;
      const endedGeneration = this.playbackGeneration;
      const endedRequest = this.playRequestSeq;
      const traceAction = this.captureTraceAction('natural-end');

      this.finalizeSession(true, 'completed');
      this.cancelActiveFade(true);
      this.status = 'ended';
      this.playIntent = false;
      this.mediaRunning = false;
      if (this.durationSeconds > 0) {
        this.currentTimeSeconds = this.durationSeconds;
      }
      this.emitState();
      void this.handleNaturalTrackEnded(endedGeneration, endedRequest, traceAction);
    });

    this.audio.addEventListener('error', () => {
      if (!this.hasCurrentMedia()) {
        return;
      }
      const track = this.getCurrentTrack();
      // Phase 6.4: If SmartConnectionManager is actively recovering/switching transport for this Remote track,
      // hold the exact media position in `loading` state without failing the queue entry or auto-skipping!
      if (track && this.isRemoteHandoverPendingFn?.(track.id)) {
        this.mediaRunning = false;
        this.pauseSessionSegment(false);
        this.cancelActiveFade(true);
        if (this.status !== 'paused') {
          this.status = 'loading';
        }
        this.emitState();
        return;
      }

      this.finalizeSession(true);
      this.cancelActiveFade(true);
      this.queueController.markCurrentPlaybackFailed();
      const capturedAttemptId = this.currentAttemptId;
      const capturedRequestSeq = this.playRequestSeq;
      const capturedGeneration = this.playbackGeneration;
      const mediaErrSnapshot = this.audio.error
        ? { code: this.audio.error.code, message: this.audio.error.message }
        : null;

      this.setErrorState(
        buildPlaybackErrorDetails({
          attemptId: capturedAttemptId,
          stage: 'runtime-media',
          track,
          mediaError: mediaErrSnapshot,
        }),
      );
      this.emitState();

      if (
        track &&
        this.externalTrackResolver?.ownsTrackId(track.id) &&
        this.externalTrackResolver.resolveRemoteDiagnosticHint
      ) {
        void this.externalTrackResolver
          .resolveRemoteDiagnosticHint(track.id)
          .then((remoteHint) => {
            if (
              !remoteHint ||
              this.playRequestSeq !== capturedRequestSeq ||
              this.playbackGeneration !== capturedGeneration
            ) {
              return;
            }
            const refined = buildPlaybackErrorDetails({
              attemptId: capturedAttemptId,
              stage: 'runtime-media',
              track,
              mediaError: mediaErrSnapshot,
              remoteFailureHint: remoteHint,
            });
            if (refined.code !== this.playbackError?.code || refined.technicalDetail !== this.playbackError?.technicalDetail) {
              this.playbackError = refined;
              this.errorMessage = refined.summary;
              this.emitState();
            }
          })
          .catch(() => {});
      }

      if (
        !this.inAudioPlayCall &&
        this.currentAttemptFromAutoAdvance &&
        !this.currentAttemptStartedPlaying
      ) {
        void this.tryAutoAdvanceAfterFailure(this.playRequestSeq, this.playbackGeneration);
      }
    });
  }

  private async tryAutoAdvanceAfterFailure(
    requestToken: number,
    generation: number,
  ): Promise<void> {
    if (requestToken !== this.playRequestSeq || generation !== this.playbackGeneration) {
      return;
    }
    const traceAction = this.captureTraceAction('retry');
    const nextCandidate = this.queueController.advanceAfterAutoPlayFailure();
    if (nextCandidate.status === 'ok') {
      await this.playQueueEntry(nextCandidate.entry, { fromAutoAdvance: true, traceAction });
    }
  }

  private markMediaPlaying(): void {
    this.mediaRunning = true;
    this.mediaHasStarted = true;
    this.status = 'playing';
    this.errorMessage = null;
    this.playbackError = null;
    this.currentAttemptStartedPlaying = true;
    this.queueController.markCurrentPlaybackStarted();
    const track = this.getCurrentTrack();
    if (track) this.startOrResumeSession(track);
    this.emitState();
  }

  private canConfirmMediaPlaying(): boolean {
    return this.playIntent && this.hasCurrentMedia() && this.status !== 'error' &&
      !this.audio.paused && !this.audio.ended && !this.audio.seeking;
  }

  private hasCurrentMedia(): boolean {
    return !this.switchingTrack && Boolean(this.activeAudioSrc) &&
      (!this.audio.currentSrc || this.audio.currentSrc === this.audio.src);
  }

  private tracePlayStarted: number | null = null;
  private traceWaitingSince: number | null = null;
  private traceLastSample = -Infinity;
  private traceSessionId: string | null = null;
  private traceStateKey: string | null = null;
  private traceTransition: {
    start: TraceActionStart;
    generation: number;
    requestSeq: number;
    sourceType: 'local' | 'remote';
    mediaAttached: boolean;
    milestones: Set<TransitionMilestone>;
  } | null = null;

  private captureTraceAction(action: TraceAction): TraceActionStart | undefined {
    if (!playbackTrace.isRecording()) return undefined;
    return { action, at: performance.now(), sessionId: playbackTrace.getSnapshot().sessionId };
  }

  private beginTraceTransition(start: TraceActionStart | undefined, remote: boolean): void {
    const recording = this.syncTraceSession();
    this.tracePlayStarted = start?.at ?? null;
    this.traceWaitingSince = null;
    this.traceTransition = null;
    if (!start || !recording) return;
    const session = playbackTrace.getSnapshot();
    if (session.scope === 'vinyl' || session.sessionId !== start.sessionId) return;

    const sourceType = remote ? 'remote' : 'local';
    this.traceTransition = {
      start, sourceType, generation: this.playbackGeneration, requestSeq: this.playRequestSeq,
      mediaAttached: false, milestones: new Set(),
    };
    playbackTrace.add('T0_user_action', {
      action: start.action, trackGeneration: this.playbackGeneration, requestSeq: this.playRequestSeq,
      sourceType, transitionElapsedMs: 0,
    }, 'transition');
    this.traceMilestone('T1_playback_intent', { playbackIntent: this.playIntent });
    this.traceMilestone('T2_queue_selection', { origin: this.queueController.getState().context?.kind ?? null });
  }

  private traceMilestone(event: TransitionMilestone, values: Record<string, TraceValue> = {}): void {
    const trace = this.traceTransition;
    if (!trace || trace.milestones.has(event) || !playbackTrace.isRecording() ||
        trace.generation !== this.playbackGeneration || trace.requestSeq !== this.playRequestSeq ||
        trace.start.sessionId !== playbackTrace.getSnapshot().sessionId) return;
    trace.milestones.add(event);
    playbackTrace.add(event, {
      ...values, trackGeneration: trace.generation, requestSeq: trace.requestSeq,
      sourceType: trace.sourceType, transitionElapsedMs: Math.round(performance.now() - trace.start.at),
    }, 'transition');
  }

  private attachTraceMedia(): void {
    if (this.traceTransition) this.traceTransition.mediaAttached = true;
  }

  private traceMediaMilestone(
    event: 'T10_media_ready' | 'T11_playing_event' | 'T12_time_advancing',
    trigger: 'loadedmetadata' | 'canplay' | 'playing' | 'timeupdate',
  ): void {
    if (!this.traceTransition?.mediaAttached || !this.hasCurrentMedia()) return;
    this.traceMilestone(event, { trigger, mediaCurrentTime: this.audio.currentTime });
  }

  private syncTraceSession(): boolean {
    if (!playbackTrace.isRecording()) return false;
    const { sessionId } = playbackTrace.getSnapshot();
    if (this.traceSessionId !== sessionId) {
      this.traceSessionId = sessionId;
      this.traceStateKey = null;
      this.traceLastSample = -Infinity;
      if (this.traceTransition?.start.sessionId !== sessionId) this.tracePlayStarted = null;
      this.traceWaitingSince = null;
    }
    return true;
  }

  private tracePlaybackFields(state: PlaybackState): Record<string, TraceValue> {
    const track = state.currentTrack;
    const mediaCurrent = this.hasCurrentMedia();
    const remote = Boolean(track && this.externalTrackResolver?.ownsTrackId(track.id));
    const extension = track?.original_path.match(/\.([a-z0-9]{1,8})$/i)?.[1];
    return {
      playbackIntent: state.intendsToPlay,
      engineStatus: state.status,
      activity: state.activity ?? null,
      actualMediaPlaying: this.mediaRunning && this.canConfirmMediaPlaying(),
      mediaPaused: this.audio.paused,
      mediaSeeking: this.audio.seeking ?? false,
      mediaReadyState: this.audio.readyState ?? null,
      mediaCurrentTime: mediaCurrent ? this.audio.currentTime : null,
      mediaDuration: mediaCurrent ? this.audio.duration : null,
      playbackRate: this.audio.playbackRate ?? null,
      bufferingState: state.activity ?? null,
      trackGeneration: state.playbackGeneration,
      requestSeq: this.playRequestSeq,
      sourceType: track ? (remote ? 'remote' : 'local') : 'unknown',
      codec: (track?.container ?? extension)?.toLowerCase() ?? null,
    };
  }

  private tracePlaybackState(state: PlaybackState): void {
    if (!this.syncTraceSession()) return;
    const fields = this.tracePlaybackFields(state);
    const { mediaCurrentTime: _time, mediaDuration: _duration, ...stableFields } = fields;
    const key = JSON.stringify(stableFields);
    if (key === this.traceStateKey) return;
    this.traceStateKey = key;
    playbackTrace.add('playback-state', fields, 'playback');
  }

  private traceMedia(event: string): void {
    if (!this.syncTraceSession() || !this.hasCurrentMedia()) return;
    const now = performance.now();
    if (event === 'timeupdate' && now - this.traceLastSample < 1000) return;
    if (event === 'timeupdate') this.traceLastSample = now;
    const position = this.audio.currentTime;
    const ranges = this.audio.buffered;
    const buffered: number[][] = [];
    let ahead: number | null = ranges ? 0 : null;
    for (let i = 0; ranges && i < Math.min(ranges.length, 16); i++) {
      const start = ranges.start(i);
      const end = ranges.end(i);
      buffered.push([start, end]);
      if (start <= position && end >= position) ahead = end - position;
    }
    if (event === 'waiting' && !this.audio.paused && this.tracePlayStarted === null) {
      this.traceWaitingSince ??= now;
    }
    const recoveredMs = event === 'playing' && this.traceWaitingSince !== null
      ? Math.round(now - this.traceWaitingSince) : null;
    const startupMs = event === 'playing' && this.tracePlayStarted !== null
      ? Math.round(now - this.tracePlayStarted) : null;
    if (['playing', 'pause', 'seeking', 'ended', 'error'].includes(event)) this.traceWaitingSince = null;
    if (event === 'playing') this.tracePlayStarted = null;
    playbackTrace.add(event, {
      ...this.tracePlaybackFields(this.cachedSnapshot),
      generation: this.playbackGeneration,
      position, buffered, bufferedAheadSeconds: ahead,
      mediaPaused: this.audio.paused, mediaEnded: this.audio.ended,
      readyState: this.audio.readyState ?? null, networkState: this.audio.networkState ?? null,
      stateBeforeEvent: this.status, explicitStop: this.explicitStopped,
      intendsToPlay: this.playIntent, mediaRunningBeforeEvent: this.mediaRunning,
      startupMs, rebufferMs: recoveredMs, mediaError: this.audio.error?.code ?? null,
    });
  }

  private async handleNaturalTrackEnded(
    endedGeneration: number,
    endedRequest: number,
    traceAction: TraceActionStart | undefined,
  ): Promise<void> {
    if (endedGeneration !== this.playbackGeneration || endedRequest !== this.playRequestSeq) {
      return;
    }
    const queueSnapBeforeEnd = this.queueController.getState();
    const endedTrackId = queueSnapBeforeEnd.currentEntry?.trackId ?? this.currentTrackId;
    const endedFromError = Boolean(this.playbackError);
    const endedIsRemote = Boolean(
      endedTrackId && this.externalTrackResolver?.ownsTrackId(endedTrackId),
    );
    const lastContext = queueSnapBeforeEnd.context;
    playbackTrace.add('natural-end', {
      origin: lastContext?.kind ?? null,
      remote: endedIsRemote,
      queueLength: queueSnapBeforeEnd.upcoming.length,
      autoContinue: this.autoContinueEnabled,
      autoNext: queueSnapBeforeEnd.controls.autoNextEnabled,
      repeat: queueSnapBeforeEnd.controls.repeatMode,
    });

    if (this.explicitStopped || this.shouldBlockAutoContinueFn?.()) {
      playbackTrace.add('auto-continue-blocked', { reason: 'stop-or-sleep' });
      return;
    }

    const resolution = this.queueController.resolveNaturalTrackEnd();
    if (endedGeneration !== this.playbackGeneration || endedRequest !== this.playRequestSeq) {
      return;
    }

    if (resolution.action === 'replay') {
      playbackTrace.add('natural-next', { action: 'repeat' });
      this.playbackGeneration += 1;
      const requestToken = ++this.playRequestSeq;
      const track = this.getCurrentTrack();
      this.currentAttemptFromAutoAdvance = false;
      this.currentAttemptStartedPlaying = false;
      this.mediaHasStarted = false;
      this.playIntent = true;
      this.beginTraceTransition(traceAction, endedIsRemote);
      this.audio.currentTime = 0;
      this.currentTimeSeconds = 0;
      this.status = 'loading';
      this.errorMessage = null;
      this.playbackError = null;
      this.emitState();

      try {
        this.attachTraceMedia();
        this.inAudioPlayCall = true;
        await this.audio.play();
        this.inAudioPlayCall = false;
        if (requestToken !== this.playRequestSeq) {
          return;
        }
        if (this.dsp.isActive()) {
          await this.dsp.resumeIfSuspended();
          if (requestToken !== this.playRequestSeq) return;
          this.emitDspState();
        }
        this.status = 'playing';
        this.currentAttemptStartedPlaying = true;
        this.queueController.markCurrentPlaybackStarted();
        if (track) {
          this.startOrResumeSession(track);
        }
        this.emitState();
      } catch (error) {
        this.inAudioPlayCall = false;
        if (requestToken !== this.playRequestSeq) {
          return;
        }
        this.queueController.markCurrentPlaybackFailed();
        this.setErrorState(
          buildPlaybackErrorDetails({
            attemptId: this.currentAttemptId,
            stage: 'play-start',
            track,
            mediaError: this.audio.error as MediaErrorContext | null,
            thrownError: error,
          }),
        );
        this.emitState();
      }
      return;
    }

    if (resolution.action === 'play-entry') {
      playbackTrace.add('natural-next', { action: 'queued-entry' });
      await this.playQueueEntry(resolution.entry, { fromAutoAdvance: true, traceAction });
      return;
    }

    // IMP-04: Automatic Playback Continuation when active queue/context naturally ends
    const controlsAfterEnd = this.queueController.getControls();
    if (
      this.autoContinueEnabled &&
      controlsAfterEnd.autoNextEnabled &&
      controlsAfterEnd.repeatMode !== 'one' &&
      controlsAfterEnd.repeatMode !== 'all' &&
      !this.explicitStopped &&
      !endedFromError &&
      !this.queueController.isClearUpcomingSuppressed() &&
      !lastContext?.autoContinueSuppressed &&
      !lastContext?.libraryScope?.closed &&
      (!lastContext?.libraryScope ||
        lastContext.libraryScope.source === 'all' ||
        !endedTrackId ||
        trackLibrarySource(endedTrackId) === lastContext.libraryScope.source) &&
      !this.shouldBlockAutoContinueFn?.()
    ) {
      const exhaustedQueue = this.queueController.getState();
      const recentIds = exhaustedQueue.history.slice(-15).map((e) => e.trackId);
      const request: AutoContinueRequest = {
        lastTrackId: endedTrackId,
        lastContext,
        shuffleEnabled: controlsAfterEnd.shuffleEnabled,
        recentTrackIds: endedTrackId && !recentIds.includes(endedTrackId) ? [...recentIds, endedTrackId] : recentIds,
      };
      const plan = endedIsRemote
        ? await this.externalTrackResolver?.resolveAutoContinue?.(request)
        : this.autoContinueResolver?.(request);
      if (endedRequest !== this.playRequestSeq || endedGeneration !== this.playbackGeneration ||
          exhaustedQueue !== this.queueController.getState() || !this.autoContinueEnabled ||
          this.status !== 'ended' || !plan || plan.context.trackIds.length === 0) {
        playbackTrace.add('auto-continue-blocked', { reason: plan ? 'intent-changed' : 'no-candidates' });
        return;
      }
      const nextEntry = this.queueController.startAutoContinueContext(
        { ...plan.context, libraryScope: lastContext?.libraryScope ?? plan.context.libraryScope },
        plan.startTrackId,
      );
      if (nextEntry) {
        playbackTrace.add('natural-next', { action: 'auto-continue', candidates: plan.context.trackIds.length });
        await this.playQueueEntry(nextEntry, { fromAutoAdvance: true, traceAction });
      }
    } else {
      playbackTrace.add('auto-continue-blocked', { reason: 'preference-repeat-or-error' });
    }
  }

  private getCurrentTrack(): TrackRecord | null {
    if (!this.currentTrackId) {
      return null;
    }
    return (
      this.trackCatalog.get(this.currentTrackId) ??
      this.currentTrackSnapshot ??
      this.externalTrackResolver?.getTrack(this.currentTrackId) ??
      null
    );
  }

  private buildSnapshot(): PlaybackState {
    const currentTrack = this.getCurrentTrack();
    const queueState = this.queueController.getState();
    const controls = queueState.controls;
    const canPrevious = this.queueController.canGoPrevious(this.currentTimeSeconds);
    if (this.canNextDirty) {
      this.cachedCanNext = this.queueController.canGoNext();
      this.canNextDirty = false;
    }
    const canNext = this.cachedCanNext;
    const activity: PlaybackState['activity'] = this.explicitStopped ? 'stopped'
      : this.status === 'idle' || this.status === 'error' || this.status === 'ended' ? this.status
        : this.audio.seeking && this.activeAudioSrc ? 'seeking'
          : !this.playIntent ? 'paused'
            : this.mediaRunning ? 'playing'
              : this.status === 'paused' || this.recoveryRequest === this.playRequestSeq ||
                (this.currentTrackId && this.isRemoteHandoverPendingFn?.(this.currentTrackId)) ? 'recovering'
                : this.mediaHasStarted ? 'buffering' : 'starting';

    return {
      status: this.status,
      activity,
      intendsToPlay: this.playIntent && this.status !== 'error',
      currentTrackId: this.currentTrackId,
      currentQueueEntryId: this.currentQueueEntryId,
      currentTrack,
      currentTimeSeconds: this.currentTimeSeconds,
      durationSeconds: this.durationSeconds,
      volume: this.volume,
      muted: this.muted,
      errorMessage: this.errorMessage,
      playbackError: this.playbackError,
      canPrevious,
      canNext,
      playbackGeneration: this.playbackGeneration,
      shuffleEnabled: controls.shuffleEnabled,
      repeatMode: controls.repeatMode,
      autoNextEnabled: controls.autoNextEnabled,
      remainingReplays: queueState.repeatRuntime.remainingReplays,
    };
  }

  private emitState(): void {
    const next = this.buildSnapshot();
    this.cachedSnapshot = next;
    this.tracePlaybackState(next);
    const prevCore = this.cachedCoreSnapshot;
    const coreChanged =
      !prevCore ||
      prevCore.status !== next.status ||
      prevCore.activity !== next.activity ||
      prevCore.intendsToPlay !== next.intendsToPlay ||
      prevCore.currentTrackId !== next.currentTrackId ||
      prevCore.currentQueueEntryId !== next.currentQueueEntryId ||
      prevCore.currentTrack !== next.currentTrack ||
      prevCore.durationSeconds !== next.durationSeconds ||
      prevCore.volume !== next.volume ||
      prevCore.muted !== next.muted ||
      prevCore.errorMessage !== next.errorMessage ||
      prevCore.playbackError !== next.playbackError ||
      prevCore.canPrevious !== next.canPrevious ||
      prevCore.canNext !== next.canNext ||
      prevCore.playbackGeneration !== next.playbackGeneration ||
      prevCore.shuffleEnabled !== next.shuffleEnabled ||
      prevCore.repeatMode !== next.repeatMode ||
      prevCore.autoNextEnabled !== next.autoNextEnabled ||
      prevCore.remainingReplays !== next.remainingReplays;
    if (coreChanged) {
      this.cachedCoreSnapshot = next;
    }

    for (const listener of this.listeners) {
      listener(next);
    }
    if (coreChanged) {
      for (const listener of this.coreListeners) {
        listener(next);
      }
    }
  }
}

let singletonEngine: AudioEngine | null = null;

/**
 * Returns the single application-wide AudioEngine instance.
 */
export function getAudioEngine(deps?: AudioEngineDependencies): AudioEngine {
  if (!singletonEngine) {
    singletonEngine = new AudioEngine(deps);
  }
  return singletonEngine;
}
