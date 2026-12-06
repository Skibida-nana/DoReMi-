import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const port = process.argv[2] || '9237';
const logDir = path.resolve('qa/logs/rfe-uat-fix5-r1');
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

await call('Page.enable');
await call('Runtime.enable');

const evalJs = async (expression) => {
  const res = await call('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression });
  if (res.exceptionDetails) {
    throw new Error(`Eval exception: ${JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result.value;
};

const snapShot = async (name) => {
  const { data } = await call('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(path.join(shotDir, `${name}.png`), Buffer.from(data, 'base64'));
};

// 1. Crawl all sidebar routes
const routeLabels = await evalJs(
  `[...document.querySelectorAll('aside button, nav button')].map(b => (b.getAttribute('aria-label') || b.textContent || '').trim()).filter(Boolean)`,
);

const routeResults = [];
for (const label of routeLabels) {
  await evalJs(`(() => {
    const target = [...document.querySelectorAll('aside button, nav button')].find(
      b => ((b.getAttribute('aria-label') || b.textContent || '').trim()) === ${JSON.stringify(label)}
    );
    target?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 750));
  const check = await evalJs(`(() => {
    const txt = document.body.innerText || '';
    return {
      crashed: txt.includes('Trang hiển thị gặp sự cố tạm thời'),
      textLen: txt.trim().length,
    };
  })()`);
  routeResults.push({ label, ...check });
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);
  await snapShot(`route-${slug}`);
}

// 2. Entry Point C: Audio Lab -> Analyzer -> Spectrogram / Spectrum / Waveform
await evalJs(`(() => {
  const target = [...document.querySelectorAll('aside button, nav button')].find(
    b => ((b.getAttribute('aria-label') || b.textContent || '').includes('Audio Lab'))
  );
  target?.click();
})()`);
await new Promise((r) => setTimeout(r, 700));
await snapShot('audiolab-analyzer-section');

const audioLabVisible = await evalJs(`Boolean(document.querySelector('[data-testid="audio-lab-analyzer-section"]')) && Boolean(document.querySelector('[data-testid="audio-lab-analyze-btn"]'))`);
assert.ok(audioLabVisible, 'Audio Lab Analyzer section must be visible');

await evalJs(`document.querySelector('[data-testid="audio-lab-analyze-btn"]')?.click()`);
await new Promise((r) => setTimeout(r, 3500));

const analyzerCheck = await evalJs(`(() => {
  const modal = document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]');
  const canvas = modal?.querySelector('canvas');
  let nonBgPixels = 0;
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(60, 20, 200, 120).data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] !== 9 || data[i + 1] !== 11 || data[i + 2] !== 16) nonBgPixels++;
    }
  }
  return {
    modalOpen: Boolean(modal),
    hasCanvas: Boolean(canvas),
    nonBgPixels,
    hasMetrics: (modal?.innerText || '').includes('Sample Peak') && (modal?.innerText || '').includes('True Peak'),
  };
})()`);
await snapShot('analyzer-spectrogram');

// Switch to Frequency Spectrum & Waveform
await evalJs(`[...document.querySelectorAll('[data-testid="audio-spectrum-analyzer-modal"] button')].find(b => b.textContent?.includes('Frequency Spectrum'))?.click()`);
await new Promise((r) => setTimeout(r, 400));
await snapShot('analyzer-spectrum');
await evalJs(`[...document.querySelectorAll('[data-testid="audio-spectrum-analyzer-modal"] button')].find(b => b.textContent?.includes('Waveform'))?.click()`);
await new Promise((r) => setTimeout(r, 400));
await snapShot('analyzer-waveform');
await evalJs(`document.querySelector('[data-testid="audio-spectrum-analyzer-modal"] button[aria-label*="Đóng"]')?.click()`);
await new Promise((r) => setTimeout(r, 300));

// 3. Entry Point B: Library -> Track Details -> File Size, Path & Analyzer
await evalJs(`(() => {
  const target = [...document.querySelectorAll('aside button, nav button')].find(
    b => ((b.getAttribute('aria-label') || b.textContent || '').includes('Thư viện'))
  );
  target?.click();
})()`);
await new Promise((r) => setTimeout(r, 800));

const editBtnFound = await evalJs(`(() => {
  const btn = document.querySelector('button[title="Chỉnh sửa thông tin bài hát"]');
  btn?.click();
  return Boolean(btn);
})()`);
await new Promise((r) => setTimeout(r, 700));
await snapShot('track-details-modal');

const detailsCheck = await evalJs(`(() => {
  const sizeText = document.querySelector('[data-testid="track-details-file-size"]')?.textContent || '';
  const pathText = document.querySelector('[data-testid="track-details-file-path"]')?.textContent || '';
  const analyzeBtn = document.querySelector('[data-testid="track-details-analyze-btn"]');
  return {
    hasBytes: sizeText.includes('bytes'),
    sizeText,
    hasPath: pathText.length > 5 && !pathText.includes('lossless-media'),
    pathText,
    hasAnalyzeBtn: Boolean(analyzeBtn),
  };
})()`);

// Click Analyzer from Track Details
await evalJs(`document.querySelector('[data-testid="track-details-analyze-btn"]')?.click()`);
await new Promise((r) => setTimeout(r, 1200));
const detailsAnalyzerOpen = await evalJs(`Boolean(document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]'))`);
await snapShot('analyzer-from-track-details');

const report = {
  timestamp: new Date().toISOString(),
  routeResults,
  audioLabVisible,
  analyzerCheck,
  editBtnFound,
  detailsCheck,
  detailsAnalyzerOpen,
  exceptionsCount: exceptions.length,
  consoleErrors,
};

await fs.writeFile(path.join(logDir, 'fix5-r1-ui-e2e.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify(report, null, 2));
ws.close();

assert.equal(exceptions.length, 0, 'Zero uncaught runtime exceptions expected');
assert.equal(consoleErrors.length, 0, `Zero console.error expected, got: ${consoleErrors.join('; ')}`);
for (const r of routeResults) {
  assert.equal(r.crashed, false, `Route "${r.label}" crashed with Error Boundary!`);
}
assert.ok(analyzerCheck.modalOpen && analyzerCheck.nonBgPixels > 100, 'Spectrogram canvas must render real data');
assert.ok(detailsCheck.hasBytes && detailsCheck.hasPath && detailsCheck.hasAnalyzeBtn, 'Track Details must show bytes, path, and Analyzer button');
assert.ok(detailsAnalyzerOpen, 'Analyzer must open from Track Details');
