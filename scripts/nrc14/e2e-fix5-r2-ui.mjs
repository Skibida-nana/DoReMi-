import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const port = process.argv[2] || '9240';
const logDir = path.resolve('qa/logs/rfe-uat-fix5-r2');
const shotDir = path.join(logDir, 'screenshots');
await fs.mkdir(shotDir, { recursive: true });

const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
assert.ok(targets.length > 0, 'No WebView2 CDP target found');

const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));

let seq = 1;
const exceptions = [];
const consoleErrors = [];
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
      } else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
        consoleErrors.push(d.params.args.map((a) => a.value || a.description).join(' '));
      }
    };
    ws.addEventListener('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });

await call('Runtime.enable');
await call('Page.enable');
const evalJs = async (expression) => {
  const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) {
    throw new Error(`Eval error: ${JSON.stringify(r.exceptionDetails)}`);
  }
  return r.result?.value;
};

const snap = async (name) => {
  const { data } = await call('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(path.join(shotDir, `${name}.png`), Buffer.from(data, 'base64'));
};

const realClick = async (selector) => {
  const rect = await evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, pe: getComputedStyle(el).pointerEvents };
  })()`);
  assert.ok(rect, `Selector not found for realClick: ${selector}`);
  assert.notEqual(rect.pe, 'none', `Element has pointer-events:none: ${selector}`);
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
};

const pressEscape = async () => {
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
};

// 1. Crawl all 11 Sidebar routes
const navLabels = await evalJs(`
  [...document.querySelectorAll('aside button[aria-label]')]
    .map(b => b.getAttribute('aria-label'))
    .filter(Boolean)
`);
const routeResults = [];
for (const label of navLabels) {
  await evalJs(`(() => {
    const b = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label') === ${JSON.stringify(label)});
    b?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 450));
  const state = await evalJs(`(() => {
    const text = document.body.innerText || '';
    const crashed = text.includes('Trang hiển thị gặp sự cố tạm thời') || text.includes('Something went wrong');
    return { crashed, textLen: text.trim().length };
  })()`);
  routeResults.push({ label, ...state });
}

// 2. ALC + AVR on Audio Lab (Entry Point C)
await evalJs(`(() => {
  const b = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label')?.includes('Audio Lab'));
  b?.click();
})()`);
await new Promise((r) => setTimeout(r, 600));
await evalJs(`document.querySelector('[data-testid="audio-lab-analyze-btn"]')?.click()`);
for (let i = 0; i < 20; i++) {
  await new Promise((r) => setTimeout(r, 400));
  const done = await evalJs(`(() => {
    const m = document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]');
    return !!m && !m.innerText.includes('Đang giải mã') && !!m.querySelector('canvas');
  })()`);
  if (done) break;
}
await new Promise((r) => setTimeout(r, 200));

const analyzerOpenCheck = await evalJs(`(() => {
  const modal = document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]');
  const canvas = modal?.querySelector('canvas');
  let nonBg = 0;
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(70, 16, 200, 100).data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] !== 9 || data[i + 1] !== 11 || data[i + 2] !== 16) nonBg++;
    }
  }
  const hasDbSelect = !!modal?.querySelector('select[aria-label="Ngưỡng dB tối thiểu"]');
  const text = modal?.innerText || '';
  return {
    modalOpen: !!modal,
    nonBg,
    hasDbSelect,
    hasProvenance: text.includes('Source provenance: Unverified'),
    hasFullScale: text.includes('FULL-SCALE SAMPLES') || text.includes('Full-Scale Samples'),
  };
})()`);
await snap('analyzer-fix5-r2-spectrogram-legend');

// Real mouse click on X button!
await realClick('[data-testid="analyzer-close-btn"]');
await new Promise((r) => setTimeout(r, 400));
const closedByX = await evalJs(`!document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]')`);

// Reopen and close with Escape!
await evalJs(`document.querySelector('[data-testid="audio-lab-analyze-btn"]')?.click()`);
await new Promise((r) => setTimeout(r, 800));
const reopened = await evalJs(`!!document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]')`);
await pressEscape();
await new Promise((r) => setTimeout(r, 400));
const closedByEscape = await evalJs(`!document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]')`);

// Repeated open/close stress test (20 cycles)
for (let i = 0; i < 20; i++) {
  await evalJs(`document.querySelector('[data-testid="audio-lab-analyze-btn"]')?.click()`);
  await new Promise((r) => setTimeout(r, 120));
  await pressEscape();
  await new Promise((r) => setTimeout(r, 120));
}
const after20CyclesClosed = await evalJs(`!document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]')`);

// 3. Entry Point B (Track Details -> Analyzer -> X returns to Track Details)
await evalJs(`(() => {
  const b = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label')?.includes('Thư viện'));
  b?.click();
})()`);
await new Promise((r) => setTimeout(r, 700));
await evalJs(`(() => {
  const btn = document.querySelector('button[title="Chỉnh sửa thông tin bài hát"]');
  btn?.click();
})()`);
await new Promise((r) => setTimeout(r, 500));

const detailsInfo = await evalJs(`(() => {
  const sizeText = document.querySelector('[data-testid="track-details-file-size"]')?.textContent || '';
  const pathText = document.querySelector('[data-testid="track-details-file-path"]')?.textContent || '';
  const lyricsText = document.querySelector('[data-testid="track-details-lyrics-summary"]')?.textContent || '';
  const analyzeBtn = document.querySelector('[data-testid="track-details-analyze-btn"]');
  return { sizeText, pathText, lyricsText, hasAnalyzeBtn: !!analyzeBtn };
})()`);
await snap('track-details-fix5-r2');

await evalJs(`document.querySelector('[data-testid="track-details-analyze-btn"]')?.click()`);
await new Promise((r) => setTimeout(r, 1200));
await realClick('[data-testid="analyzer-close-btn"]');
await new Promise((r) => setTimeout(r, 400));
const returnedToTrackDetails = await evalJs(`
  !document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]') &&
  !!document.querySelector('[data-testid="track-details-analyze-btn"]')
`);
await pressEscape();
await new Promise((r) => setTimeout(r, 300));

// 4. LIA Controlled Lyrics Matrix with synthetic FLAC/M4A/WAV + Sidecar LRC via FFmpeg
const fixtureDir = await fs.mkdtemp(path.join(os.tmpdir(), 'not-fix5-r2-lyrics-'));
const flacPlain = path.join(fixtureDir, '01-flac-plain.flac');
const flacLrc = path.join(fixtureDir, '02-flac-timed.flac');
const m4aAlac = path.join(fixtureDir, '03-alac-embedded.m4a');
const wavSidecar = path.join(fixtureDir, '04-wav-sidecar.wav');
const lrcSidecar = path.join(fixtureDir, '04-wav-sidecar.lrc');

execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=12', '-metadata', 'title=Synthetic FLAC Plain', '-metadata', 'artist=FIX5R2 QA', '-metadata', 'LYRICS=Dòng một tiếng Việt\nDòng hai không dấu thời gian', flacPlain], { stdio: 'ignore' });
execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=frequency=523:duration=12', '-metadata', 'title=Synthetic FLAC Timed', '-metadata', 'artist=FIX5R2 QA', '-metadata', 'LYRICS=[00:00.50]Câu mở đầu FLAC\n[00:04.00]Câu thứ hai sau 4 giây', flacLrc], { stdio: 'ignore' });
execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=frequency=659:duration=12', '-c:a', 'alac', '-metadata', 'title=Synthetic ALAC Embedded', '-metadata', 'artist=FIX5R2 QA', '-metadata', 'lyrics=Lời nhúng trong ALAC M4A\nDòng hai có dấu tiếng Việt', m4aAlac], { stdio: 'ignore' });
execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=12', '-c:a', 'pcm_s16le', wavSidecar], { stdio: 'ignore' });
await fs.writeFile(lrcSidecar, '\uFEFF[00:01.00]Sidecar LRC dòng 1\n[00:05.00]Sidecar LRC dòng 2\n', 'utf8');

const importedIds = await evalJs(`(async () => {
  const invoke = window.__TAURI_INTERNALS__.invoke;
  const paths = ${JSON.stringify([flacPlain, flacLrc, m4aAlac, wavSidecar])};
  await invoke('library_import_files_from_paths', { paths });
  const snap = await window.losslessApi.getLibrarySnapshot();
  const normSet = new Set(paths.map((p) => p.toLowerCase()));
  return snap.tracks.filter((t) => normSet.has(t.original_path.toLowerCase()));
})()`);

// Verify Lyrics via getTrackLyrics AND test LRC modify/remove refresh + Now Playing / Focus Vinyl
let lyricsMatrix = [];
let lrcRefreshCheck = null;
let nowPlayingLyricsCheck = null;
if (Array.isArray(importedIds) && importedIds.length === 4) {
  for (const t of importedIds) {
    const lyr = await evalJs(`window.losslessApi.getTrackLyrics(${JSON.stringify(t.id)})`);
    lyricsMatrix.push({
      title: t.title,
      codec: t.codec,
      source: lyr.source,
      format: lyr.format,
      timedCount: lyr.timedLines.length,
      plainCount: lyr.plainLines.length,
      rawSample: lyr.rawContent.slice(0, 60),
    });
  }

  // Test LRC modify & remove refresh on wavSidecar
  const wavTrack = importedIds.find((t) => t.original_path.toLowerCase() === wavSidecar.toLowerCase());
  await fs.writeFile(lrcSidecar, '[00:01.00]Sidecar LRC ĐÃ SỬA\n[00:05.00]Dòng mới\n', 'utf8');
  const afterModify = await evalJs(`window.losslessApi.getTrackLyrics(${JSON.stringify(wavTrack.id)})`);
  await fs.rm(lrcSidecar);
  const afterRemove = await evalJs(`window.losslessApi.getTrackLyrics(${JSON.stringify(wavTrack.id)})`);
  lrcRefreshCheck = {
    modifiedHasUpdatedText: afterModify.rawContent.includes('ĐÃ SỬA'),
    removedSource: afterRemove.source,
    removedFormat: afterRemove.format,
  };

  // Reload so libraryStore picks up the 4 newly imported synthetic fixtures
  await call('Page.reload');
  await new Promise((r) => setTimeout(r, 1400));

  // Play timed FLAC and check Now Playing Standard Lyrics & Focus Vinyl
  const timedFlac = importedIds.find((t) => t.original_path.toLowerCase() === flacLrc.toLowerCase());
  await evalJs(`(() => {
    const b = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label')?.includes('Thư viện'));
    b?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 800));
  const playTriggered = await evalJs(`(() => {
    const titleEl = document.querySelector('p[title="Synthetic FLAC Timed"]');
    const row = titleEl?.closest('div[role="button"], div.group, div[class*="grid"]');
    if (!row) return false;
    row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    row.click();
    return true;
  })()`);
  await new Promise((r) => setTimeout(r, 1000));
  await evalJs(`(() => {
    const b = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label')?.includes('đang phát'));
    b?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 1000));
  // Ensure Lyrics tab is visible in NowPlaying if tabs exist
  await evalJs(`(() => {
    const lyrBtn = [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Lời bài hát');
    lyrBtn?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 500));
  nowPlayingLyricsCheck = await evalJs(`(() => {
    const text = document.body.innerText || '';
    return {
      playTriggered: ${JSON.stringify(playTriggered)},
      hasFlacLine1: text.includes('Câu mở đầu FLAC'),
      hasFlacLine2: text.includes('Câu thứ hai sau 4 giây'),
    };
  })()`);
  await snap('now-playing-lyrics-fix5-r2');

  // Stop playback and clean up all synthetic tracks so Owner's Library stays clean
  await evalJs(`(() => {
    const audio = document.querySelector('audio');
    if (audio) { audio.pause(); audio.src = ''; }
  })()`);
  await evalJs(`(async () => {
    const snap = await window.losslessApi.getLibrarySnapshot();
    const trash = snap.tracks.filter(t => t.original_path.includes('not-fix5-r2-lyrics-')).map(t => t.id);
    if (trash.length) await window.losslessApi.removeTracksFromLibrary(trash);
  })()`);
}
await fs.rm(fixtureDir, { recursive: true, force: true });

const summary = {
  timestamp: new Date().toISOString(),
  routeResults,
  analyzerOpenCheck,
  closedByX,
  reopened,
  closedByEscape,
  after20CyclesClosed,
  detailsInfo,
  returnedToTrackDetails,
  lyricsMatrix,
  lrcRefreshCheck,
  nowPlayingLyricsCheck,
  exceptionsCount: exceptions.length,
  consoleErrors,
};

await fs.writeFile(path.join(logDir, 'fix5-r2-ui-e2e.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
ws.close();

assert.equal(exceptions.length, 0, 'Zero uncaught runtime exceptions expected');
assert.equal(consoleErrors.length, 0, `Zero console.error expected, got: ${consoleErrors.join('; ')}`);
for (const r of routeResults) {
  assert.equal(r.crashed, false, `Route "${r.label}" crashed with Error Boundary!`);
}
assert.ok(analyzerOpenCheck.modalOpen && analyzerOpenCheck.nonBg > 100, 'Spectrogram must render');
assert.ok(analyzerOpenCheck.hasDbSelect && analyzerOpenCheck.hasProvenance, 'Legend dB selector and provenance required');
assert.equal(closedByX, true, 'Analyzer must close via real mouse click on X');
assert.equal(reopened, true, 'Analyzer must reopen cleanly');
assert.equal(closedByEscape, true, 'Analyzer must close via Escape');
assert.equal(after20CyclesClosed, true, 'Analyzer must survive 20 open/close cycles');
assert.ok(detailsInfo.sizeText.includes('MiB') && detailsInfo.pathText.length > 0 && detailsInfo.hasAnalyzeBtn, 'Track Details MiB + path + analyzer required');
assert.equal(returnedToTrackDetails, true, 'Closing Analyzer from Track Details must return to Track Details');
assert.ok(nowPlayingLyricsCheck?.hasFlacLine1 && nowPlayingLyricsCheck?.hasFlacLine2, 'Now Playing must render embedded FLAC LRC lyrics');
