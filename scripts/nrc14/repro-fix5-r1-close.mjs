import fs from 'node:fs/promises';
import path from 'node:path';

const port = process.argv[2] || '9239';
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 1;
const call = (method, params = {}) =>
  new Promise((res, rej) => {
    const id = seq++;
    const onMsg = (e) => {
      const d = JSON.parse(e.data);
      if (d.id === id) {
        ws.removeEventListener('message', onMsg);
        d.error ? rej(new Error(JSON.stringify(d.error))) : res(d.result);
      }
    };
    ws.addEventListener('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });
await call('Runtime.enable');
await call('DOM.enable');
const evalJs = async (expression) => {
  const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return r.result?.value;
};

// Navigate to Audio Lab & open Analyzer
await evalJs(`(() => { const b = [...document.querySelectorAll('aside button')].find(x => x.getAttribute('aria-label')?.includes('Audio Lab')); b?.click(); })()`);
await new Promise((r) => setTimeout(r, 800));
await evalJs(`document.querySelector('[data-testid="audio-lab-analyze-btn"]')?.click()`);
await new Promise((r) => setTimeout(r, 2500));

const diag = await evalJs(`(() => {
  const modal = document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]');
  const closeBtn = modal?.querySelector('button[aria-label="Đóng trình phân tích phổ âm"]');
  const rect = closeBtn?.getBoundingClientRect();
  const csModal = modal ? getComputedStyle(modal) : null;
  const csBtn = closeBtn ? getComputedStyle(closeBtn) : null;
  const hitEl = rect ? document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) : null;
  return {
    modalExists: !!modal,
    closeBtnExists: !!closeBtn,
    modalPointerEvents: csModal?.pointerEvents,
    btnPointerEvents: csBtn?.pointerEvents,
    parentPointerEvents: modal?.parentElement ? getComputedStyle(modal.parentElement).pointerEvents : null,
    elementFromPoint: hitEl ? { tag: hitEl.tagName, testid: hitEl.getAttribute('data-testid'), ariaLabel: hitEl.getAttribute('aria-label'), className: hitEl.className } : null,
    rect: rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null,
  };
})()`);

// Try real CDP mouse click at close button coordinates!
if (diag.rect) {
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: diag.rect.x, y: diag.rect.y, button: 'left', clickCount: 1 });
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: diag.rect.x, y: diag.rect.y, button: 'left', clickCount: 1 });
  await new Promise((r) => setTimeout(r, 400));
}
const afterMouseClick = await evalJs(`!!document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]')`);

// Try Escape key!
await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await new Promise((r) => setTimeout(r, 400));
const afterEscape = await evalJs(`!!document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]')`);

const result = { diag, afterMouseClick, afterEscape };
await fs.mkdir(path.resolve('qa/logs/rfe-uat-fix5-r2'), { recursive: true });
await fs.writeFile(path.resolve('qa/logs/rfe-uat-fix5-r2/repro-close-failure.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
ws.close();
