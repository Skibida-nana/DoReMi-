import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleDisabledAudioRequest, parseAudioRequest } from '../src/main/native/audio-protocol';

const trackId = 'be4ed3b3-0695-4d45-8bcd-4c0e126aa569';

test('native audio accepts local library UUIDs, never renderer-supplied paths', () => {
  const request = { version: 1, command: 'open', generation: 1, payload: { trackId } };
  assert.deepEqual(parseAudioRequest(request), request);
  for (const payload of [{ trackId: 'C:\\file.wav' }, { trackId, path: 'C:\\file.wav' }, { trackId: 42 }]) {
    assert.equal(parseAudioRequest({ ...request, payload }), null);
  }
  assert.equal(parseAudioRequest({ ...request, generation: 0 }), null);
});

test('native audio validates generation, payload and policy exactly', () => {
  const seek = { version: 1, command: 'seek', generation: 1, payload: { positionSeconds: 0 } };
  assert.deepEqual(parseAudioRequest(seek), seek);
  for (const positionSeconds of [-1, Infinity, NaN, '10']) {
    assert.equal(parseAudioRequest({ ...seek, payload: { positionSeconds } }), null);
  }
  assert.equal(parseAudioRequest({ version: 1, command: 'play', generation: 1, payload: null }), null);
  assert.equal(parseAudioRequest({ version: 1, command: 'queryState', generation: 1 }), null);
  assert.equal(parseAudioRequest({ version: 1, command: 'setOutputMode', payload: { mode: 'shared' } }), null);
  const mode = { version: 1, command: 'setOutputMode', payload: { mode: 'exclusive', fallbackPolicy: 'shared' } };
  assert.deepEqual(parseAudioRequest(mode), mode);
});

test('disabled runtime reports capabilities and declines playback operations', () => {
  const response = handleDisabledAudioRequest({ version: 1, command: 'queryCapabilities' });
  assert.ok(response.ok);
  assert.equal(response.result.enabled, false);
  assert.deepEqual(handleDisabledAudioRequest({ version: 1, command: 'play', generation: 1 }), {
    ok: false, code: 'DISABLED',
  });
  assert.deepEqual(handleDisabledAudioRequest({ version: 2, command: 'queryCapabilities' }), {
    ok: false, code: 'PROTOCOL_MISMATCH',
  });
});
