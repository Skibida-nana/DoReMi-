import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { formatFileSize } from '../src/renderer/src/utils/formatters';

test('RFE-FIX5-R2: AudioSpectrumAnalyzerModal fixes OverlayPortal layer, pointer-events-auto, Escape, and dB color legend', async () => {
  const modalSrc = await fs.readFile(
    path.resolve('src/renderer/src/components/AudioSpectrumAnalyzerModal.tsx'),
    'utf8',
  );
  assert.ok(modalSrc.includes('<OverlayPortal layer="modal">'), 'Analyzer must mount in modal OverlayPortal layer');
  assert.ok(modalSrc.includes('pointer-events-auto'), 'Analyzer backdrop must override OverlayPortal pointer-events-none');
  assert.ok(modalSrc.includes("e.key === 'Escape'"), 'Analyzer must handle Escape key');
  assert.ok(modalSrc.includes('data-testid="analyzer-close-btn"'), 'Analyzer close button must have testid');
  assert.ok(modalSrc.includes('dbToColor(db, dbMin, dbMax)'), 'Spectrogram must render calibrated dB color legend');
  assert.ok(modalSrc.includes('Source provenance: Unverified'), 'Must preserve honest provenance notice');
});

test('RFE-FIX5-R2: formatFileSize uses binary KiB/MiB/GiB units consistently', () => {
  assert.equal(formatFileSize(31938679), '30.46 MiB');
  assert.equal(formatFileSize(1536), '1.5 KiB');
  assert.equal(formatFileSize(512), '512 B');
});

test('RFE-FIX5-R2: Tauri Rust backend integrates lyrics_engine for embedded and sidecar LRC with isolated fix5-r2-library.db', async () => {
  const [libRs, libraryRs, lyricsRs, confRaw] = await Promise.all([
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/lib.rs'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/library.rs'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/lyrics_engine.rs'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/tauri.conf.json'), 'utf8'),
  ]);
  const conf = JSON.parse(confRaw) as { productName: string; identifier: string };
  assert.match(conf.productName, /^NOT NRC-14 (?:Tauri UAT FIX5 R2|CCA) Experimental$/);
  assert.match(conf.identifier, /^com\.losslessplayer\.nrc14\.tauri\.(?:fix5\.r2|cca)$/);
  assert.ok(libRs.includes('mod lyrics_engine;'));
  assert.ok(libRs.includes('lyrics_engine::resolve_track_lyrics'));
  assert.ok(libRs.includes('fix5-r2-library.db') || libRs.includes('cca-library.db'));
  assert.ok(libraryRs.includes('CREATE TABLE IF NOT EXISTS track_lyrics'));
  assert.ok(lyricsRs.includes('extract_embedded_lyrics'));
  assert.ok(lyricsRs.includes('find_sidecar_lrc'));
  assert.ok(lyricsRs.includes('decode_lyrics_bytes'));
});
