import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

test('RFE-FIX-05: tauri-preload-shim fixes removeTracksFromLibrary RemoveTracksResult and exposes Track Details + Analyzer APIs', async () => {
  const shim = await fs.readFile(path.resolve('qa/experiments/nrc14-tauri/tauri-preload-shim.ts'), 'utf8');

  assert.ok(shim.includes('removedTrackIds'), 'removeTracksFromLibrary must return removedTrackIds');
  assert.ok(shim.includes('addExclusion'), 'removeTracksFromLibrary must pass addExclusion');
  assert.ok(shim.includes("'library_show_in_folder'"), 'showTrackInFolder must invoke library_show_in_folder');
  assert.ok(shim.includes("'library_get_track_details'"), 'getTrackSourceDetails must invoke library_get_track_details');
  assert.ok(shim.includes("'audio_analyze_track'"), 'analyzeTrackSpectrum must invoke audio_analyze_track');
  assert.ok(shim.includes("'audio_analyze_cancel'"), 'cancelTrackSpectrumAnalysis must invoke audio_analyze_cancel');
});

test('RFE-FIX-05: Tauri FIX5 backend isolates fix5-library.db, prevents seed resurrection, and integrates not_audio::acra', async () => {
  const [confRaw, libRs, libraryRs, analyzerRs] = await Promise.all([
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/tauri.conf.json'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/lib.rs'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/library.rs'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/analyzer_bridge.rs'), 'utf8'),
  ]);

  const conf = JSON.parse(confRaw) as { productName: string; identifier: string };
  assert.match(conf.productName, /^NOT NRC-14 (?:Tauri UAT FIX5(?: R[12])?|CCA) Experimental$/);
  assert.match(conf.identifier, /^com\.losslessplayer\.nrc14\.tauri\.(?:fix5(?:\.r[12])?|cca)$/);

  for (const sym of ['library_show_in_folder', 'library_get_track_details', 'audio_analyze_track', 'audio_analyze_cancel']) {
    assert.ok(libRs.includes(sym), `lib.rs missing "${sym}"`);
  }
  assert.ok(libRs.includes('fix5-library.db') || libRs.includes('fix5-r1-library.db') || libRs.includes('fix5-r2-library.db') || libRs.includes('cca-library.db'));
  for (const sym of ['seed_completed', 'RemoveTracksResult', 'TrackSourceDetails', 'exclusions']) {
    assert.ok(libraryRs.includes(sym), `library.rs missing "${sym}"`);
  }
  assert.ok(analyzerRs.includes('not_audio::acra::analyze_file'), 'analyzer_bridge.rs must reuse not_audio::acra::analyze_file');
});
