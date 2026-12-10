import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeAudioAdapter, type NativeAudioTransport } from '../src/renderer/src/player/native-audio-adapter';
import {
  NATIVE_AUDIO_PROTOCOL_VERSION,
  type NativeAudioCommand,
  type NativeAudioEvent,
  type NativeAudioRequest,
  type NativeAudioResponse,
} from '../src/shared/types/native-audio';
import type { EqSlotConfig } from '../src/shared/types/audio-dsp';
import type { ReplayGainSettings } from '../src/shared/types/stage6';
import type { PlaybackTransitionSettings } from '../src/shared/types/stage5';
import type { NaliDspSettings } from '../src/shared/types/nali-dsp';

const SAMPLE_SLOT: EqSlotConfig = {
  mode: 'graphic',
  graphicGainsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  parametricBands: [],
  preampDb: 0,
  autoHeadroom: true,
  activePresetId: null,
};

const DEFAULT_RG: ReplayGainSettings = {
  mode: 'off',
  preventClipping: true,
};

const DEFAULT_TRANSITION: PlaybackTransitionSettings = {
  enabled: false,
  durationSec: 1,
};

function createMockTransport() {
  const requests: Array<{ command: NativeAudioCommand; generation?: number; payload?: unknown }> = [];
  const listeners = new Set<(event: NativeAudioEvent) => void>();
  let pureAudio = false;
  let lastDspBypassed = true;

  const transport: NativeAudioTransport = {
    async request<C extends NativeAudioCommand>(
      req: NativeAudioRequest<C>,
    ): Promise<NativeAudioResponse<C>> {
      const anyReq = req as { command: NativeAudioCommand; generation?: number; payload?: unknown };
      requests.push({
        command: anyReq.command,
        generation: anyReq.generation,
        payload: anyReq.payload,
      });
      switch (req.command) {
        case 'queryCapabilities':
          return {
            ok: true,
            result: {
              protocolVersion: NATIVE_AUDIO_PROTOCOL_VERSION,
              enabled: true,
              codecs: { FLAC: 'supported', ALAC: 'supported', WAV_PCM: 'supported' },
              outputModes: { shared: 'supported', exclusive: 'supported' },
              pureAudio: 'supported',
            },
          } as unknown as NativeAudioResponse<C>;
        case 'listOutputDevices':
          return {
            ok: true,
            result: [
              {
                id: 'dev-1',
                name: 'Default DAC',
                isDefault: true,
                supportsShared: true,
                supportsExclusive: true,
              },
            ],
          } as unknown as NativeAudioResponse<C>;
        case 'open':
          return {
            ok: true,
            result: {
              generation: req.generation,
              status: 'ready',
              positionSeconds: 0,
              durationSeconds: 180,
            },
          } as unknown as NativeAudioResponse<C>;
        case 'play':
          return {
            ok: true,
            result: {
              generation: req.generation,
              status: 'playing',
              positionSeconds: 0,
              durationSeconds: 180,
            },
          } as unknown as NativeAudioResponse<C>;
        case 'setPureAudio':
          pureAudio = (anyReq.payload as { enabled: boolean }).enabled;
          return {
            ok: true,
            result: {
              generation: null,
              status: 'idle',
              positionSeconds: 0,
              durationSeconds: null,
            },
          } as unknown as NativeAudioResponse<C>;
        case 'setDsp': {
          const payload = anyReq.payload as NaliDspSettings;
          lastDspBypassed =
            pureAudio ||
            (!payload.audioLab.enabled &&
              payload.replayGain.mode === 'off' &&
              payload.volume === 1 &&
              !payload.muted &&
              !payload.transition.enabled);
          return {
            ok: true,
            result: {
              version: 1,
              generation: req.generation,
              revision: payload.revision,
              digitalGain: payload.muted ? 0 : payload.volume,
              dspBypassed: lastDspBypassed,
              pureAudio,
            },
          } as unknown as NativeAudioResponse<C>;
        }
        case 'queryDsp':
          return {
            ok: true,
            result: {
              version: 1,
              generation: req.generation,
              revision: 1,
              digitalGain: 1,
              dspBypassed: lastDspBypassed,
              pureAudio,
            },
          } as unknown as NativeAudioResponse<C>;
        case 'queryVisualization':
          return {
            ok: true,
            result: pureAudio
              ? null
              : {
                  version: 1,
                  generation: req.generation,
                  sequence: 1,
                  sampleRateHz: 48000,
                  peak: 0.5,
                  rms: 0.25,
                  spectrum: Array.from({ length: 32 }, (_, i) => (i + 1) / 32),
                },
          } as unknown as NativeAudioResponse<C>;
        case 'querySignalPath':
          return {
            ok: true,
            result: {
              codec: 'FLAC',
              pcm: { sampleRateHz: 96000, validBits: 24, containerBits: 24, channels: 2 },
              requestedOutputMode: pureAudio ? 'exclusive' : 'shared',
              activeOutputMode: pureAudio ? 'exclusive' : 'shared',
              deviceId: 'dev-1',
              pureAudioRequested: pureAudio,
              dspBypassed: pureAudio ? true : lastDspBypassed,
              verification: 'APP_PIPELINE_VERIFIED',
              fallbackReason: null,
            },
          } as unknown as NativeAudioResponse<C>;
        default:
          return { ok: false, code: 'INVALID_REQUEST' } as unknown as NativeAudioResponse<C>;
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return { transport, requests };
}

test('NRC-08: NativeAudioAdapter stages DSP before open, applies after open, and resets revision per generation', async () => {
  const { transport, requests } = createMockTransport();
  const adapter = new NativeAudioAdapter(transport);
  await adapter.initialize();

  const staged = await adapter.setDsp({
    audioLab: {
      enabled: true,
      spectrumEnabled: true,
      slot: SAMPLE_SLOT,
    },
    replayGain: DEFAULT_RG,
    trackReplayGain: null,
    volume: 0.75,
    muted: false,
    transition: DEFAULT_TRANSITION,
  });
  assert.equal(staged, null, 'setDsp before openTrack is staged without sending IPC');

  const open1 = await adapter.openTrack('track-1', 1);
  assert.equal(open1.ok, true);

  const setDspReqs1 = requests.filter((r) => r.command === 'setDsp');
  assert.equal(setDspReqs1.length, 1);
  assert.equal(setDspReqs1[0].generation, 1);
  assert.equal((setDspReqs1[0].payload as NaliDspSettings).revision, 1);
  assert.equal(adapter.getSnapshot().dspState?.dspBypassed, false);

  await adapter.setDsp({
    audioLab: {
      enabled: true,
      spectrumEnabled: true,
      slot: SAMPLE_SLOT,
    },
    replayGain: DEFAULT_RG,
    trackReplayGain: null,
    volume: 0.5,
    muted: true,
    transition: DEFAULT_TRANSITION,
  });
  const setDspReqs2 = requests.filter((r) => r.command === 'setDsp');
  assert.equal(setDspReqs2.length, 2);
  assert.equal((setDspReqs2[1].payload as NaliDspSettings).revision, 2);
  assert.equal(adapter.getSnapshot().dspState?.digitalGain, 0);

  const open2 = await adapter.openTrack('track-2', 2);
  assert.equal(open2.ok, true);
  const setDspReqs3 = requests.filter((r) => r.command === 'setDsp');
  assert.equal(setDspReqs3.length, 3);
  assert.equal(setDspReqs3[2].generation, 2);
  assert.equal((setDspReqs3[2].payload as NaliDspSettings).revision, 1);

  adapter.dispose();
});

test('NRC-08: Pure Audio disables visualization polling and preserves bypass', async () => {
  const { transport, requests } = createMockTransport();
  const adapter = new NativeAudioAdapter(transport);
  await adapter.initialize();
  await adapter.openTrack('track-1', 1);

  const vizBefore = await adapter.queryVisualization();
  assert.ok(vizBefore && vizBefore.spectrum.length === 32);

  const pureRes = await adapter.setPureAudio(true, null);
  assert.equal(pureRes.ok, true);

  const countBefore = requests.filter((r) => r.command === 'queryVisualization').length;
  const vizDuringPure = await adapter.queryVisualization();
  const countAfter = requests.filter((r) => r.command === 'queryVisualization').length;

  assert.equal(vizDuringPure, null);
  assert.equal(countAfter, countBefore, 'Must not poll visualization while Pure Audio is active');

  adapter.dispose();
});

test('NRC-08 / FIX-01: NativeAudioAdapter.getSnapshot() returns cached reference and coalesces rapid setDsp', async () => {
  const { transport, requests } = createMockTransport();
  const adapter = new NativeAudioAdapter(transport);
  await adapter.initialize();

  const s1 = adapter.getSnapshot();
  const s2 = adapter.getSnapshot();
  assert.strictEqual(s1, s2, 'getSnapshot() MUST return cached referential identity for useSyncExternalStore');

  await adapter.openTrack('track-1', 1);
  const s3 = adapter.getSnapshot();
  const s4 = adapter.getSnapshot();
  assert.notStrictEqual(s3, s1, 'getSnapshot() updates reference after state change');
  assert.strictEqual(s3, s4, 'getSnapshot() remains referentially stable across repeated reads');

  // Fire 5 rapid slider updates synchronously without awaiting each
  const updates = [0.2, 0.4, 0.6, 0.8, 0.95].map((vol) =>
    adapter.setDsp({
      audioLab: { enabled: true, spectrumEnabled: false, slot: SAMPLE_SLOT },
      replayGain: DEFAULT_RG,
      trackReplayGain: null,
      volume: vol,
      muted: false,
      transition: DEFAULT_TRANSITION,
    }),
  );
  await Promise.all(updates);

  const setDspReqs = requests.filter((r) => r.command === 'setDsp');
  assert.ok(setDspReqs.length < 5, `Expected coalescing (< 5 IPCs), got ${setDspReqs.length}`);
  const lastPayload = setDspReqs[setDspReqs.length - 1].payload as NaliDspSettings;
  assert.equal(lastPayload.volume, 0.95, 'Latest slider value must win after coalescing');

  adapter.dispose();
});
