import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const port = process.argv[2] || '9235';
const outPath = path.resolve('qa/logs/rfe-uat-fix5/fix5-webview2-e2e.json');
await fs.mkdir(path.dirname(outPath), { recursive: true });

const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
assert.ok(targets.length > 0, 'No WebView2 CDP target found');

const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));

let seq = 1;
const exceptions = [];
const call = (method, params = {}) =>
  new Promise((res, rej) => {
    const id = seq++;
    const onMsg = (e) => {
      const d = JSON.parse(e.data);
      if (d.id === id) {
        ws.removeEventListener('message', onMsg);
        d.error ? rej(new Error(JSON.stringify(d.error))) : res(d.result);
      } else if (d.method === 'Runtime.exceptionThrown') {
        exceptions.push(d.params);
      }
    };
    ws.addEventListener('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });

await call('Runtime.enable');

const expression = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const snap = await window.losslessApi.getLibrarySnapshot();
  const out = {
    trackCount: snap.tracks.length,
    codecs: [...new Set(snap.tracks.map((t) => t.codec))],
    trackDetails: null,
    flacAnalysis: null,
    flacAnalysisCached: null,
    alacAnalysis: null,
    removeInvalidCheck: null,
    playbackFlac: null,
    playbackAlac: null,
  };

  const flac = snap.tracks.find((t) => t.codec === 'FLAC');
  const alac = snap.tracks.find((t) => t.codec === 'ALAC');

  if (flac) {
    out.trackDetails = await window.losslessApi.getTrackSourceDetails(flac.id);
    const r1 = await window.losslessApi.analyzeTrackSpectrum(flac.id, { fftSize: 4096, channelMode: 'combined' });
    const r2 = await window.losslessApi.analyzeTrackSpectrum(flac.id, { fftSize: 4096, channelMode: 'combined' });
    out.flacAnalysis = {
      codec: r1.codec,
      sampleRateHz: r1.sampleRateHz,
      nyquistHz: r1.nyquistHz,
      durationSec: r1.durationSec,
      sourceFileSizeBytes: r1.sourceFileSizeBytes,
      spectrogramFrames: r1.spectrogramFrames,
      spectrogramBins: r1.spectrogramBins,
      spectrumLen: r1.spectrumBinsDb.length,
      waveformLen: r1.waveformBins.length,
      samplePeakDbfs: r1.samplePeakDbfs,
      truePeakDbtp: r1.truePeakDbtp,
      integratedLoudnessLufs: r1.integratedLoudnessLufs,
      cached: r1.cached,
    };
    out.flacAnalysisCached = r2.cached;
  }

  if (alac) {
    const ra = await window.losslessApi.analyzeTrackSpectrum(alac.id, { fftSize: 4096, channelMode: 'combined' });
    out.alacAnalysis = {
      codec: ra.codec,
      sampleRateHz: ra.sampleRateHz,
      nyquistHz: ra.nyquistHz,
      spectrogramFrames: ra.spectrogramFrames,
      spectrogramBins: ra.spectrogramBins,
      sourceFileSizeBytes: ra.sourceFileSizeBytes,
    };
  }

  out.removeInvalidCheck = await window.losslessApi.removeTracksFromLibrary(['00000000-0000-4000-8000-000000000099'], { addExclusion: false });

  const testPlay = async (tr) => {
    if (!tr) return null;
    const v = await window.losslessApi.verifyTrack(tr.id);
    if (!v.exists) return { verifyFailed: v };
    const a = new Audio();
    a.crossOrigin = 'anonymous';
    a.volume = 0.05;
    a.src = 'http://lossless-media.localhost/track/' + tr.id;
    a.load();
    const loaded = await new Promise((r) => {
      const t = setTimeout(() => r(false), 5000);
      a.addEventListener('canplay', () => { clearTimeout(t); r(true); }, { once: true });
      a.addEventListener('error', () => { clearTimeout(t); r(false); }, { once: true });
    });
    await a.play().catch(() => {});
    await sleep(400);
    const t1 = a.currentTime;
    await sleep(400);
    const t2 = a.currentTime;
    const err = a.error?.code ?? null;
    a.pause();
    return { loaded, t1, t2, progressed: t2 > t1, err };
  };

  out.playbackFlac = await testPlay(flac);
  out.playbackAlac = await testPlay(alac);
  return out;
})()`;

const res = await call('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression });
const result = {
  timestamp: new Date().toISOString(),
  exceptionsCount: exceptions.length,
  report: res.result.value,
};
await fs.writeFile(outPath, JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify(result, null, 2));
ws.close();

assert.equal(result.exceptionsCount, 0);
const rep = result.report;
assert.ok(Array.isArray(rep.removeInvalidCheck.removedTrackIds), 'removeTracksFromLibrary must return removedTrackIds array');
if (rep.flacAnalysis) {
  assert.equal(rep.flacAnalysis.spectrogramFrames, 256);
  assert.equal(rep.flacAnalysis.spectrogramBins, 128);
  assert.equal(rep.flacAnalysis.nyquistHz, rep.flacAnalysis.sampleRateHz / 2);
  assert.equal(rep.flacAnalysisCached, true);
  assert.ok(rep.trackDetails && rep.trackDetails.exists && rep.trackDetails.fileSizeBytes > 0);
}
if (rep.playbackFlac) {
  assert.equal(rep.playbackFlac.err, null);
  assert.ok(rep.playbackFlac.loaded && rep.playbackFlac.progressed);
}
if (rep.playbackAlac) {
  assert.equal(rep.playbackAlac.err, null);
  assert.ok(rep.playbackAlac.loaded && rep.playbackAlac.progressed);
}
