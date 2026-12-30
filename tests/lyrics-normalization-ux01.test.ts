import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeLyricsDocument, parseLyrics, groupTimedLyrics, findActiveLyricGroupIndex } from '../src/shared/utils/lyrics-parser';

const first = (raw: string) => normalizeLyricsDocument(raw).lines[0];

test('enhanced timestamps retain segment timing', () => {
  assert.deepEqual(first('[00:01]<00:01.20>one <00:02>two').words, [
    { timeSec: 1.2, text: 'one ' }, { timeSec: 2, text: 'two' },
  ]);
});

test('split Vietnamese syllables retain only real word boundaries', () => {
  assert.equal(first('[03:13]<03:13.136>nh\u01b0<03:13.450>ng <03:14>em').cleanText, 'nh\u01b0ng em');
});

test('speaker markers are recognized before or after an initial word tag', () => {
  for (const voice of ['v1', 'v2', 'm', 'f', 'bg', 'duet']) {
    const line = first('[00:01]<00:01>' + voice + ': hi');
    assert.equal(line.voice, voice);
    assert.equal(line.cleanText, 'hi');
    assert.equal(line.words?.[0].text, 'hi');
  }
});

test('background wrappers work on timed and enhanced-only lines', () => {
  for (const prefix of ['[00:02]', '']) {
    const line = first(prefix + '[bg:<00:02>echo]');
    assert.equal(line.voice, 'bg');
    assert.equal(line.cleanText, 'echo');
    assert.equal(line.lineTimestampSec, 2);
  }
});

test('plain speaker-like text and literal colons survive', () => {
  assert.equal(first('v1: note').cleanText, 'v1: note');
  assert.equal(first('[00:01]Chapter 1: v2: at 03:00').cleanText, 'Chapter 1: v2: at 03:00');
});

test('repeated timestamps shift word timing and preserve simultaneous line order', () => {
  const raw = '[00:10][01:20.50]<00:11>first\n[00:10]second';
  const lines = normalizeLyricsDocument(raw).lines;
  assert.deepEqual(lines.map(l => l.lineTimestampSec), [10, 10, 80.5]);
  assert.equal(lines[2].words?.[0].timeSec, 81.5);
  const groups = groupTimedLyrics(parseLyrics(raw).timedLines);
  assert.deepEqual(groups[0].lines, ['first', 'second']);
  assert.equal(findActiveLyricGroupIndex(groups, 81), 1);
});

test('offset is global, signed and clamps at zero', () => {
  for (const [offset, time] of [['+500', 0], ['-500', 0.75]] as const) {
    const line = first('[00:00.25]<00:00.25>a\n[offset:' + offset + ']');
    assert.equal(line.lineTimestampSec, time);
    assert.equal(line.words?.[0].timeSec, time);
  }
});

test('metadata, identity, BOM and both newline conventions', () => {
  for (const newline of ['\r\n', '\n']) {
    const ctx = { trackId: 'a', sourceId: 'b', lyricsVersion: 3 };
    const doc = normalizeLyricsDocument('\uFEFF[ar:tester]' + newline + '[00:03]ok', ctx);
    assert.deepEqual(doc, { ...ctx, metadata: { ar: 'tester' }, lines: [{ lineTimestampSec: 3, cleanText: 'ok' }] });
  }
});

test('empty, malformed and unfinished tags remain bounded', () => {
  assert.deepEqual(normalizeLyricsDocument('').lines, []);
  assert.equal(first('[00:99]text').lineTimestampSec, null);
  assert.doesNotThrow(() => first('[<'.repeat(8192)));
});
