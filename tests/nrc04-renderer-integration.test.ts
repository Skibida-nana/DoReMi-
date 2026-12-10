import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AudioEngine,
  type AudioElementLike,
  type MediaErrorLike,
} from '../src/renderer/src/player/audio-engine';
import {
  formatVerificationBadge,
  type NativeAudioTransport,
} from '../src/renderer/src/player/native-audio-adapter';
import {
  NATIVE_AUDIO_PROTOCOL_VERSION,
  type NativeAudioCapabilities,
  type NativeAudioCommand,
  type NativeAudioEvent,
  type NativeAudioRequest,
  type NativeAudioResponse,
  type NativeAudioState,
  type OutputMode,
  type PlaybackGeneration,
  type SignalPathSnapshot,
} from '../src/shared/types/native-audio';
import { createDefaultAudioLabSettings } from '../src/shared/utils/audio-dsp';
import type { TrackRecord } from '../src/shared/types/track';

class FakeAudioElement implements AudioElementLike {
  src = '';
  currentTime = 0;
  duration = 180;
  volume = 1;
  muted = false;
  preload = 'metadata';
  paused = true;
  ended = false;
  error: MediaErrorLike | null = null;
  playCalls = 0;
  pauseCalls = 0;
  private listeners = new Map<string, Set<() => void>>();

  addEventListener(type: string, listener: () => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }
  emit(type: string): void {
    for (const l of this.listeners.get(type) ?? []) l();
  }
  load(): void {
    this.currentTime = 0;
    this.ended = false;
    this.error = null;
  }
  async play(): Promise<void> {
    this.playCalls += 1;
    this.paused = false;
    this.ended = false;
    this.emit('loadedmetadata');
    this.emit('playing');
  }
  pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
    this.emit('pause');
  }
}

class ContractMockNativeTransport implements NativeAudioTransport {
  capabilities: NativeAudioCapabilities;
  generation: PlaybackGeneration | null = null;
  state: NativeAudioState = {
    generation: null,
    status: 'idle',
    positionSeconds: 0,
    durationSeconds: 180,
  };
  outputMode: OutputMode = 'shared';
  deviceId: string | null = null;
  pureAudio = false;
  requests: NativeAudioRequest[] = [];
  private listeners = new Set<(event: NativeAudioEvent) => void>();

  constructor(enabled = true) {
    this.capabilities = {
      protocolVersion: NATIVE_AUDIO_PROTOCOL_VERSION,
      enabled,
      codecs: {
        FLAC: enabled ? 'verified' : 'unsupported',
        ALAC: enabled ? 'verified' : 'unsupported',
        WAV_PCM: enabled ? 'verified' : 'unsupported',
      },
      outputModes: {
        shared: enabled ? 'implemented' : 'unsupported',
        exclusive: enabled ? 'implemented' : 'unsupported',
      },
      pureAudio: enabled ? 'implemented' : 'unsupported',
    };
  }

  emitEvent(event: NativeAudioEvent): void {
    for (const l of this.listeners) l(event);
  }

  subscribe(listener: (event: NativeAudioEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async request<C extends NativeAudioCommand>(
    req: NativeAudioRequest<C>,
  ): Promise<NativeAudioResponse<C>> {
    const anyReq = req as NativeAudioRequest;
    this.requests.push(anyReq);
    if (anyReq.command === 'queryCapabilities') {
      return { ok: true, result: this.capabilities } as NativeAudioResponse<C>;
    }
    if (!this.capabilities.enabled) {
      return { ok: false, code: 'DISABLED' };
    }
    switch (anyReq.command) {
      case 'listOutputDevices':
        return {
          ok: true,
          result: [
            { id: 'dev-speakers', name: 'Speakers (Realtek)', isDefault: true },
            { id: 'dev-dac', name: 'USB Hi-Res DAC', isDefault: false },
          ],
        } as NativeAudioResponse<C>;
      case 'open':
      case 'load':
        this.generation = anyReq.generation;
        this.state = {
          generation: anyReq.generation,
          status: 'ready',
          positionSeconds: 0,
          durationSeconds: 210,
        };
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
      case 'play':
        if (anyReq.generation !== this.generation) return { ok: false, code: 'STALE_GENERATION' };
        this.state = { ...this.state, status: 'playing' };
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
      case 'pause':
        if (anyReq.generation !== this.generation) return { ok: false, code: 'STALE_GENERATION' };
        this.state = { ...this.state, status: 'paused' };
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
      case 'resume':
        if (anyReq.generation !== this.generation) return { ok: false, code: 'STALE_GENERATION' };
        this.state = { ...this.state, status: 'playing' };
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
      case 'seek':
        if (anyReq.generation !== this.generation) return { ok: false, code: 'STALE_GENERATION' };
        this.state = { ...this.state, positionSeconds: anyReq.payload.positionSeconds };
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
      case 'stop':
        this.generation = null;
        this.state = { generation: null, status: 'idle', positionSeconds: 0, durationSeconds: null };
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
      case 'setOutputMode':
        this.outputMode = anyReq.payload.mode;
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
      case 'selectOutputDevice':
        this.deviceId = anyReq.payload.deviceId;
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
      case 'setPureAudio':
        this.pureAudio = anyReq.payload.enabled;
        if (anyReq.payload.enabled) this.outputMode = 'exclusive';
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
      case 'querySignalPath': {
        const snap: SignalPathSnapshot = {
          generation: this.generation ?? 0,
          codec: 'FLAC',
          pcm: {
            sampleRateHz: 96000,
            channels: 2,
            channelMask: 3,
            sampleType: 'signed-int',
            validBits: 24,
            containerBits: 32,
          },
          dspBypassed: true,
          digitalGain: 1,
          requestedOutputMode: this.outputMode,
          activeOutputMode: this.outputMode,
          outputFormat: null,
          deviceId: this.deviceId,
          pureAudio: this.pureAudio,
          verification:
            this.outputMode === 'exclusive'
              ? ['PCM_BIT_EXACT_VERIFIED', 'NATIVE_FORMAT_MATCH', 'EXCLUSIVE_PATH_ACTIVE', 'HARDWARE_OUTPUT_NOT_VERIFIED']
              : ['PCM_BIT_EXACT_VERIFIED', 'BIT_PERFECT_UNAVAILABLE'],
          fallbackReason: null,
        };
        return { ok: true, result: snap } as NativeAudioResponse<C>;
      }
      case 'queryState':
        return { ok: true, result: this.state } as NativeAudioResponse<C>;
    }
  }
}

function makeTrack(id: string, title: string, codec = 'FLAC', container = 'FLAC'): TrackRecord {
  const now = new Date().toISOString();
  return {
    id,
    original_path: `D:\\Music\\${title}.${container.toLowerCase()}`,
    normalized_path: `d:\\music\\${title.toLowerCase()}.${container.toLowerCase()}`,
    title,
    artist: 'Test Artist',
    album: 'Test Album',
    duration_ms: 210000,
    codec,
    container,
    sample_rate_hz: 96000,
    bit_depth: 24,
    bitrate_bps: 2800000,
    file_size_bytes: 40000000,
    modified_at_ms: 1700000000000,
    status: 'available',
    added_at: now,
    updated_at: now,
  };
}

test('Native Audio stays disabled by default and rejects opt-in when backend disabled', async () => {
  const audio = new FakeAudioElement();
  const transport = new ContractMockNativeTransport(false);
  const engine = new AudioEngine({
    createAudioElement: () => audio,
    nativeTransport: transport,
    verifyTrack: async (id) => ({ trackId: id, exists: true, status: 'available' }),
  });
  await engine.initializeNativeAudio();
  assert.equal(engine.getNativeAudioSnapshot().requestedEngine, 'existing');
  await engine.setPlaybackEngineMode('native');
  assert.equal(engine.getNativeAudioSnapshot().requestedEngine, 'existing');
  assert.equal(engine.getNativeAudioSnapshot().lastErrorCode, 'DISABLED');
  engine.dispose();
});

test('Single Playback Ownership: Existing <-> Native switching preserves position and paused intent', async () => {
  const audio = new FakeAudioElement();
  const transport = new ContractMockNativeTransport(true);
  const t1 = makeTrack('11111111-1111-4111-8111-111111111111', 'HiRes FLAC');
  const engine = new AudioEngine({
    createAudioElement: () => audio,
    nativeTransport: transport,
    verifyTrack: async (id) => ({ trackId: id, exists: true, status: 'available' }),
  });
  engine.setQueue([t1]);
  await engine.initializeNativeAudio();

  // Play on Existing first, seek to 42s
  await engine.play(t1.id);
  engine.seek(42);
  assert.equal(audio.playCalls, 1);

  // Switch to Native while playing -> Existing pauses, Native opens & plays at 42s
  await engine.setPlaybackEngineMode('native');
  assert.equal(audio.paused, true);
  assert.equal(engine.getNativeAudioSnapshot().activeEngine, 'native');
  assert.equal(engine.getPlaybackState().status, 'playing');
  assert.equal(engine.getPlaybackState().currentTimeSeconds, 42);

  // Pause Native, then switch back to Existing -> Existing MUST stay paused (no autoplay!)
  engine.pause();
  assert.equal(engine.getPlaybackState().status, 'paused');
  const playCallsBeforeSwitch = audio.playCalls;
  await engine.setPlaybackEngineMode('existing');
  assert.equal(engine.getNativeAudioSnapshot().activeEngine, 'existing');
  assert.equal(engine.getPlaybackState().status, 'paused');
  assert.equal(audio.playCalls, playCallsBeforeSwitch);
  engine.dispose();
});

test('Stale generation events from retired tracks are strictly ignored', async () => {
  const audio = new FakeAudioElement();
  const transport = new ContractMockNativeTransport(true);
  const t1 = makeTrack('11111111-1111-4111-8111-111111111111', 'Track 1');
  const t2 = makeTrack('22222222-2222-4222-8222-222222222222', 'Track 2');
  const engine = new AudioEngine({
    createAudioElement: () => audio,
    nativeTransport: transport,
    verifyTrack: async (id) => ({ trackId: id, exists: true, status: 'available' }),
  });
  engine.setQueue([t1, t2]);
  await engine.initializeNativeAudio();
  await engine.setPlaybackEngineMode('native');

  await engine.play(t1.id);
  const gen1 = engine.getPlaybackState().playbackGeneration;
  await engine.play(t2.id);
  const gen2 = engine.getPlaybackState().playbackGeneration;
  assert.ok(gen2 > gen1);

  // Emit stale ended/position event for gen1 -> must NOT advance or mutate t2
  transport.emitEvent({
    version: NATIVE_AUDIO_PROTOCOL_VERSION,
    type: 'ended',
    generation: gen1,
    data: { generation: gen1, status: 'ended', positionSeconds: 210, durationSeconds: 210 },
  });
  assert.equal(engine.getPlaybackState().currentTrackId, t2.id);
  assert.equal(engine.getPlaybackState().status, 'playing');
  engine.dispose();
});

test('Unsupported codecs (MP3) fall back cleanly to Existing Engine without failing', async () => {
  const audio = new FakeAudioElement();
  const transport = new ContractMockNativeTransport(true);
  const mp3 = makeTrack('33333333-3333-4333-8333-333333333333', 'Legacy MP3', 'MP3', 'MP3');
  const engine = new AudioEngine({
    createAudioElement: () => audio,
    nativeTransport: transport,
    verifyTrack: async (id) => ({ trackId: id, exists: true, status: 'available' }),
  });
  engine.setQueue([mp3]);
  await engine.initializeNativeAudio();
  await engine.setPlaybackEngineMode('native');

  await engine.play(mp3.id);
  assert.equal(engine.getNativeAudioSnapshot().activeEngine, 'existing');
  assert.equal(engine.getPlaybackState().status, 'playing');
  assert.ok(engine.getNativeAudioSnapshot().lastFallbackReason);
  engine.dispose();
});

test('Pure Audio enforces unity gain conflict guard and honest verification badge', async () => {
  const audio = new FakeAudioElement();
  const transport = new ContractMockNativeTransport(true);
  const engine = new AudioEngine({
    createAudioElement: () => audio,
    nativeTransport: transport,
    verifyTrack: async (id) => ({ trackId: id, exists: true, status: 'available' }),
  });
  await engine.initializeNativeAudio();

  // Enable EQ -> Pure Audio must reject with PURE_AUDIO_CONFLICT
  engine.setAudioLabSettings({ ...createDefaultAudioLabSettings(), enabled: true });
  const conflictRes = await engine.setNativePureAudio(true);
  assert.equal(conflictRes.ok, false);
  if (!conflictRes.ok) assert.equal(conflictRes.code, 'PURE_AUDIO_CONFLICT');

  // Disable EQ -> Pure Audio succeeds
  engine.setAudioLabSettings({ ...createDefaultAudioLabSettings(), enabled: false });
  const okRes = await engine.setNativePureAudio(true);
  assert.equal(okRes.ok, true);

  assert.equal(
    formatVerificationBadge(['PCM_BIT_EXACT_VERIFIED', 'NATIVE_FORMAT_MATCH', 'EXCLUSIVE_PATH_ACTIVE', 'HARDWARE_OUTPUT_NOT_VERIFIED']),
    'Exclusive — Format Matched (Hardware Output Not Verified)',
  );
  assert.equal(
    formatVerificationBadge(['PCM_BIT_EXACT_VERIFIED', 'BIT_PERFECT_UNAVAILABLE']),
    'Shared Mode · Bit-Perfect Unavailable',
  );
  engine.dispose();
});

test('Utility Process failure triggers clean fallback without crashing playback state', async () => {
  const audio = new FakeAudioElement();
  const transport = new ContractMockNativeTransport(true);
  const t1 = makeTrack('44444444-4444-4444-8444-444444444444', 'Track Fail');
  const engine = new AudioEngine({
    createAudioElement: () => audio,
    nativeTransport: transport,
    verifyTrack: async (id) => ({ trackId: id, exists: true, status: 'available' }),
  });
  engine.setQueue([t1]);
  await engine.initializeNativeAudio();
  await engine.setPlaybackEngineMode('native');
  await engine.play(t1.id);
  const gen = engine.getPlaybackState().playbackGeneration;

  transport.emitEvent({
    version: NATIVE_AUDIO_PROTOCOL_VERSION,
    type: 'processFailure',
    generation: gen,
    data: { code: 'PROCESS_FAILURE' },
  });

  assert.equal(engine.getPlaybackState().status, 'error');
  assert.equal(engine.getNativeAudioSnapshot().activeEngine, 'existing');
  assert.equal(engine.getNativeAudioSnapshot().lastErrorCode, 'PROCESS_FAILURE');
  engine.dispose();
});
