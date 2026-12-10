import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePressure, parseResourceMetrics } from '../src/main/native/resource-protocol';

test('pressure sample distinguishes measured, estimated, and unknown', () => {
  assert.deepEqual(parsePressure({ kind: 'estimated', value: 'critical' }), { kind: 'estimated', value: 'critical' });
  assert.deepEqual(parsePressure({ kind: 'unknown', value: null }), { kind: 'unknown', value: null });
  assert.equal(parsePressure({ kind: 'measured', value: 'nominal' }), null);
  assert.equal(parsePressure({ kind: 'unknown', value: 'critical' }), null);
});

test('resource snapshots reject impossible allocation and unbounded records', () => {
  const snapshot = {
    version: 1, sampledAtMs: 100, mode: { kind: 'configured', value: 'conservative' },
    pressure: { kind: 'unknown', value: null }, buffer: { kind: 'unknown', value: null }, budgets: [], memory: [],
  };
  assert.deepEqual(parseResourceMetrics(snapshot), snapshot);
  const budget = {
    owner: 'native.pcm-ring', priority: 0, minBytes: 8, targetBytes: 16, maxBytes: 24, allocatedBytes: 25,
    reclaimPolicy: 'protected', reason: 'PCM',
  };
  assert.equal(parseResourceMetrics({ ...snapshot, budgets: [budget] }), null);
  assert.equal(parseResourceMetrics({ ...snapshot, budgets: Array(4).fill({ ...budget, allocatedBytes: 24 }) }), null);
});
