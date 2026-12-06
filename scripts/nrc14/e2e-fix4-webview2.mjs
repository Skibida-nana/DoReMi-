import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const port = process.argv[2] || '9232';
const outPath = path.resolve('qa/logs/rfe-uat-fix4/fix4-webview2-e2e.json');
await fs.mkdir(path.dirname(outPath), { recursive: true });

const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
assert.ok(targets.length > 0, 'No WebView2 CDP target found');

const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));

let seq = 1;
const networkEvents = [];
const consoleErrors = [];
const call = (method, params = {}) =>
  new Promise((res, rej) => {
    const id = seq++;
    const onMsg = (e) => {
      const d = JSON.parse(e.data);
      if (d.id === id) {
        ws.removeEventListener('message', onMsg);
        d.error ? rej(new Error(JSON.stringify(d.error))) : res(d.result);
      } else if (d.method === 'Network.responseReceived' || d.method === 'Network.loadingFailed') {
        networkEvents.push({ method: d.method, params: d.params });
      } else if (d.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(d.params);
      }
    };
    ws.addEventListener('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });

await call('Network.enable');
await call('Runtime.enable');

const expression = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const snap = await window.losslessApi.getLibrarySnapshot();
  const report = {
    origin: location.origin,
    trackCount: snap.tracks.length,
    codecsPresent: [...new Set(snap.tracks.map((t) => t.codec))],
    verifyExisting: null,
    verifyInvalid: null,
    lyricsCheck: null,
    artworkDomCheck: null,
    httpEdgeChecks: {},
    playbackChecks: {},
  };

  // 1. VerifyTrack checks
  if (snap.tracks.length > 0) {
    report.verifyExisting = await window.losslessApi.verifyTrack(snap.tracks[0].id);
    report.lyricsCheck = await window.losslessApi.getTrackLyrics(snap.tracks[0].id);
  }
  report.verifyInvalid = await window.losslessApi.verifyTrack('00000000-0000-4000-8000-000000000000');

  // 2. Artwork DOM <img> check (real WebView2 decode & naturalWidth)
  const artTrack = snap.tracks.find((t) => Boolean(t.artwork_url));
  if (artTrack) {
    report.artworkDomCheck = await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve({
        url: artTrack.artwork_url,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      });
      img.onerror = () => resolve({ url: artTrack.artwork_url, error: 'IMG_LOAD_ERROR' });
      img.src = artTrack.artwork_url;
    });
  }

  // 3. HTTP HEAD, Range, Suffix Range, 416, Invalid UUID
  if (snap.tracks.length > 0) {
    const tid = snap.tracks[0].id;
    const url = 'http://lossless-media.localhost/track/' + tid;
    const headRes = await fetch(url, { method: 'HEAD' });
    const r0 = await fetch(url, { headers: { Range: 'bytes=0-4095' } });
    const r0Buf = await r0.arrayBuffer();
    const rSuf = await fetch(url, { headers: { Range: 'bytes=-512' } });
    const rSufBuf = await rSuf.arrayBuffer();
    const r416 = await fetch(url, { headers: { Range: 'bytes=999999999-' } });
    const rBad = await fetch('http://lossless-media.localhost/track/not-a-uuid');
    report.httpEdgeChecks = {
      headStatus: headRes.status,
      headAcceptRanges: headRes.headers.get('accept-ranges'),
      headLength: Number(headRes.headers.get('content-length') || '0'),
      range0Status: r0.status,
      range0Len: r0Buf.byteLength,
      range0Header: r0.headers.get('content-range'),
      suffixStatus: rSuf.status,
      suffixLen: rSufBuf.byteLength,
      oobStatus: r416.status,
      badUuidStatus: rBad.status,
    };
  }

  // 4. Real WebView2 Audio playback + seek + pause + resume per codec (FLAC, ALAC, WAV)
  const testCodec = async (codecName) => {
    const tr = snap.tracks.find((t) => (t.codec || '').toUpperCase().includes(codecName));
    if (!tr) return { skipped: true, reason: 'NO_FIXTURE_IN_DB' };
    const v = await window.losslessApi.verifyTrack(tr.id);
    if (!v.exists) return { trackId: tr.id, verifyFailed: v };

    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.volume = 0.05;
    const events = [];
    for (const ev of ['loadstart', 'loadedmetadata', 'canplay', 'playing', 'seeked', 'pause', 'error']) {
      audio.addEventListener(ev, () => events.push(ev));
    }
    const url = 'http://lossless-media.localhost/track/' + tr.id;
    audio.src = url;
    audio.load();

    const loaded = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 5000);
      audio.addEventListener('canplay', () => { clearTimeout(timer); resolve(true); }, { once: true });
      audio.addEventListener('error', () => { clearTimeout(timer); resolve(false); }, { once: true });
    });

    let playErr = null;
    try { await audio.play(); } catch (e) { playErr = String(e); }
    await sleep(450);
    const t1 = audio.currentTime;
    await sleep(450);
    const t2 = audio.currentTime;
    const targetSeek = Math.min(Math.max(1, (audio.duration || 5) * 0.25), Math.max(1, (audio.duration || 5) - 1));
    audio.currentTime = targetSeek;
    await sleep(300);
    const tSeek = audio.currentTime;
    audio.pause();
    await sleep(200);
    const tPause = audio.currentTime;

    const out = {
      trackId: tr.id,
      title: tr.title,
      codec: tr.codec,
      bitDepth: tr.bit_depth,
      sampleRateHz: tr.sample_rate_hz,
      loaded,
      currentSrc: audio.currentSrc,
      duration: audio.duration,
      t1,
      t2,
      tSeek,
      tPause,
      progressed: t2 > t1,
      seekMoved: Math.abs(tSeek - targetSeek) < 1.5,
      events,
      playErr,
      mediaErrCode: audio.error?.code ?? null,
    };
    audio.src = '';
    return out;
  };

  report.playbackChecks.FLAC = await testCodec('FLAC');
  report.playbackChecks.ALAC = await testCodec('ALAC');
  report.playbackChecks.WAV = await testCodec('WAV');

  return report;
})()`;

const res = await call('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression });
const value = res.result.value;

const output = {
  timestamp: new Date().toISOString(),
  consoleErrorCount: consoleErrors.length,
  report: value,
  mediaNetworkCount: networkEvents.filter((e) => JSON.stringify(e).includes('lossless-media')).length,
};

await fs.writeFile(outPath, JSON.stringify(output, null, 2), 'utf8');
console.log(JSON.stringify(output, null, 2));
ws.close();

assert.equal(output.consoleErrorCount, 0, 'Zero uncaught runtime exceptions expected');
if (value.trackCount > 0) {
  assert.equal(value.verifyExisting.exists, true, 'verifyTrack must succeed for existing track');
  assert.equal(value.verifyInvalid.exists, false, 'verifyTrack must reject missing UUID');
  assert.equal(value.httpEdgeChecks.headStatus, 200);
  assert.equal(value.httpEdgeChecks.range0Status, 206);
  assert.equal(value.httpEdgeChecks.range0Len, 4096);
  assert.equal(value.httpEdgeChecks.suffixStatus, 206);
  assert.equal(value.httpEdgeChecks.suffixLen, 512);
  assert.equal(value.httpEdgeChecks.oobStatus, 416);
  assert.equal(value.httpEdgeChecks.badUuidStatus, 404);
  if (value.artworkDomCheck) {
    assert.ok(value.artworkDomCheck.complete && value.artworkDomCheck.naturalWidth > 0, 'Artwork must render in WebView2 DOM');
  }
  for (const codec of ['FLAC', 'ALAC', 'WAV']) {
    const c = value.playbackChecks[codec];
    if (c && !c.skipped) {
      assert.equal(c.mediaErrCode, null, `${codec} must have zero MediaError`);
      assert.ok(c.loaded, `${codec} must emit canplay`);
      assert.ok(c.progressed, `${codec} currentTime must advance (${c.t1} -> ${c.t2})`);
    }
  }
}
