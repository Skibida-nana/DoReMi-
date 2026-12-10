import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { MAX_PAYLOAD_BYTES, parseRequest } from '../src/main/native/protocol';

test('NRC-02 accepts allowlisted commands and an exact binary view', () => {
  const bytes = new Uint8Array([0, 2, 3, 0]).subarray(1, 3);
  assert.deepEqual(parseRequest({ version: 1, id: 1, command: 'ping' }), {
    version: 1, id: 1, command: 'ping',
  });
  assert.deepEqual(parseRequest({ version: 1, id: 2, command: 'checksum', payload: bytes }), {
    version: 1, id: 2, command: 'checksum', payload: bytes,
  });
});

test('NRC-02 rejects invalid versions, correlation IDs, commands and payloads', () => {
  const ping = { version: 1, id: 1, command: 'ping' };
  for (const invalid of [
    null, { ...ping, version: 2 }, { ...ping, id: 0 }, { ...ping, id: 1.5 },
    { ...ping, id: Number.MAX_SAFE_INTEGER + 1 }, { ...ping, command: 'eval' },
    { ...ping, payload: new Uint8Array() }, { ...ping, unexpected: true },
    { ...ping, command: 'checksum', payload: [1, 2, 3] },
    { ...ping, command: 'checksum', payload: new Uint8Array(MAX_PAYLOAD_BYTES + 1) },
  ]) assert.equal(parseRequest(invalid), null);
});
