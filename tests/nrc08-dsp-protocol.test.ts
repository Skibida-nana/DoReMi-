import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleDisabledAudioRequest, parseAudioRequest } from '../src/main/native/audio-protocol';
import { createDefaultEqSlotConfig } from '../src/shared/utils/audio-dsp';
import type { NaliDspSettings } from '../src/shared/types/nali-dsp';

const payload: NaliDspSettings = {
  version: 1, revision: 1,
  audioLab: { enabled: true, spectrumEnabled: true, slot: createDefaultEqSlotConfig() },
  replayGain: { mode: 'album', preventClipping: true },
  trackReplayGain: { albumGainDb: null, albumPeak: null, trackGainDb: -6, trackPeak: 0.9 },
  muted: false, volume: 0.8, transition: { enabled: true, durationSec: 0.5 },
};
const request = { version: 1, command: 'setDsp', generation: 5, payload };

test('NALI accepts bounded settings and generation-scoped queries on native transport', () => {
  assert.deepEqual(parseAudioRequest(request), request);
  for (const command of ['queryDsp', 'queryVisualization']) {
    const query = { version: 1, command, generation: 5 };
    assert.deepEqual(parseAudioRequest(query), query);
    assert.equal(parseAudioRequest({ ...query, generation: 0 }), null);
    assert.equal(parseAudioRequest({ ...query, payload: {} }), null);
    assert.deepEqual(handleDisabledAudioRequest(query), { ok: false, code: 'DISABLED' });
  }
});

test('NALI rejects unsupported revisions, values and filter shapes', () => {
  for (const override of [
    { version: 2 }, { revision: 0 }, { revision: 2 ** 53 }, { revision: 1.5 },
    { volume: NaN }, { volume: Infinity }, { volume: 1.1 }, { muted: 'false' },
    { transition: { enabled: true, durationSec: 100 } },
    { trackReplayGain: { ...payload.trackReplayGain, trackGainDb: -41 } },
    { trackReplayGain: { ...payload.trackReplayGain, trackPeak: 5 } },
  ]) {
    assert.equal(parseAudioRequest({ ...request, payload: { ...payload, ...override } }), null);
  }
  const slot = payload.audioLab.slot;
  for (const override of [
    { graphicGainsDb: new Array(10) }, { graphicGainsDb: [...slot.graphicGainsDb, 0] },
    { parametricBands: slot.parametricBands.map((band) => ({ ...band, frequencyHz: 20001 })) },
    { parametricBands: slot.parametricBands.map((band) => ({ ...band, q: Infinity })) },
    { parametricBands: slot.parametricBands.map((band) => ({ ...band, type: 'unknown' })) },
  ]) {
    assert.equal(parseAudioRequest({
      ...request, payload: { ...payload, audioLab: { ...payload.audioLab, slot: { ...slot, ...override } } },
    }), null);
  }
});
