import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const port = process.argv[2] || '9233';
const outPath = path.resolve('qa/logs/rfe-uat-fix4/fix4-ui-playback-e2e.json');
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
  const clickText = (needle) => {
    const els = [...document.querySelectorAll('button, a, [role="button"]')];
    const target = els.find((el) => (el.textContent || '').includes(needle));
    if (target) { target.click(); return true; }
    return false;
  };

  // Navigate to Library
  const navLib = clickText('Thư viện');
  await sleep(900);

  // Find first playable track row button and double-click / click play
  const playButtons = [...document.querySelectorAll('button[aria-label*="Phát"], button[title*="Phát"], tr, [data-track-id]')];
  let triggered = false;
  const rows = [...document.querySelectorAll('tbody tr, [role="row"]')];
  if (rows.length > 0) {
    rows[0].dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    triggered = true;
  } else if (playButtons.length > 0) {
    playButtons[0].click();
    triggered = true;
  }
  await sleep(1800);

  const audioEl = document.querySelector('audio');
  const t1 = audioEl ? audioEl.currentTime : null;
  await sleep(600);
  const t2 = audioEl ? audioEl.currentTime : null;

  const imgs = [...document.querySelectorAll('img')].map((img) => ({
    src: img.src,
    complete: img.complete,
    naturalWidth: img.naturalWidth,
  })).filter((i) => i.src.includes('lossless-media.localhost/artwork'));

  return {
    navLib,
    triggered,
    rowCount: rows.length,
    audioSrc: audioEl ? audioEl.currentSrc : null,
    audioPaused: audioEl ? audioEl.paused : null,
    audioErr: audioEl?.error?.code ?? null,
    t1,
    t2,
    progressed: t1 !== null && t2 !== null && t2 > t1,
    artworkImgsLoaded: imgs.filter((i) => i.complete && i.naturalWidth > 0).length,
    artworkImgsTotal: imgs.length,
  };
})()`;

const res = await call('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression });
const result = {
  timestamp: new Date().toISOString(),
  exceptionsCount: exceptions.length,
  ui: res.result.value,
};
await fs.writeFile(outPath, JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify(result, null, 2));
ws.close();
assert.equal(result.exceptionsCount, 0);
