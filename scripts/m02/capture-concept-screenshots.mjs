import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';

const rootDir = path.resolve('qa', 'design', 'not-2.0-m02-concepts');
const outDir = path.resolve('docs', 'not-2.0', 'm02', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const browserPaths = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];
const browserExe = browserPaths.find((p) => fs.existsSync(p));
if (!browserExe) throw new Error('Neither Edge nor Chrome found for screenshot capture');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = path.resolve(rootDir, rel);
  if (!full.startsWith(rootDir) || !fs.existsSync(full)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(full);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

await new Promise((res) => server.listen(0, '127.0.0.1', res));
const port = server.address().port;
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m02-cdp-shots-'));
const cdpPort = 9335;

const proc = spawn(
  browserExe,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userData}`,
    'about:blank',
  ],
  { stdio: 'ignore', windowsHide: true },
);

try {
  let wsUrl = '';
  for (let i = 0; i < 40; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) => r.json());
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(250);
  }
  if (!wsUrl) throw new Error('Headless browser CDP did not become ready');

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  let idSeq = 1;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result);
    }
  });
  const send = (method, params = {}) => {
    const id = idSeq++;
    const p = new Promise((res, rej) => pending.set(id, { res, rej }));
    ws.send(JSON.stringify({ id, method, params }));
    return p;
  };

  await send('Page.enable');

  const shots = [
    { name: '00-concepts-comparison-hub.png', path: '/index.html', w: 1320, h: 1020 },
    { name: '01-concept-a-win-home-dark.png', path: '/concept-a/index.html?viewport=windows&theme=dark&screen=home', w: 1320, h: 880 },
    { name: '02-concept-a-win-library-light.png', path: '/concept-a/index.html?viewport=windows&theme=light&screen=library', w: 1320, h: 880 },
    { name: '03-concept-a-win-focus-dark.png', path: '/concept-a/index.html?viewport=windows&theme=dark&screen=focus', w: 1320, h: 880 },
    { name: '04-concept-a-android-portrait-home.png', path: '/concept-a/index.html?viewport=android-portrait&theme=dark&screen=home', w: 460, h: 920 },
    { name: '05-concept-a-android-landscape-focus-light.png', path: '/concept-a/index.html?viewport=android-landscape&theme=light&screen=focus', w: 920, h: 500 },
    { name: '06-concept-b-win-home-dark.png', path: '/concept-b/index.html?viewport=windows&theme=dark&screen=home', w: 1320, h: 880 },
    { name: '07-concept-b-win-library-dark.png', path: '/concept-b/index.html?viewport=windows&theme=dark&screen=library', w: 1320, h: 880 },
    { name: '08-concept-b-android-landscape-orbital-dark.png', path: '/concept-b/index.html?viewport=android-landscape&theme=dark&screen=orbital', w: 920, h: 500 },
    { name: '09-concept-c-win-library-dark.png', path: '/concept-c/index.html?viewport=windows&theme=dark&screen=library', w: 1320, h: 880 },
    { name: '10-concept-c-win-connect-dark.png', path: '/concept-c/index.html?viewport=windows&theme=dark&screen=connect', w: 1320, h: 880 },
    { name: '11-concept-c-android-portrait-library-light.png', path: '/concept-c/index.html?viewport=android-portrait&theme=light&screen=library', w: 460, h: 920 },
    { name: '12-concept-c-android-landscape-standard-light.png', path: '/concept-c/index.html?viewport=android-landscape&theme=light&screen=standard', w: 920, h: 500 },
  ];

  const results = [];
  for (const s of shots) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: s.w,
      height: s.h,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send('Page.navigate', { url: `http://127.0.0.1:${port}${s.path}` });
    await sleep(450);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const buf = Buffer.from(shot.data, 'base64');
    const outPath = path.join(outDir, s.name);
    fs.writeFileSync(outPath, buf);
    results.push({ name: s.name, bytes: buf.length });
  }
  ws.close();
  console.log(JSON.stringify({ captured: results.length, results }, null, 2));
} finally {
  server.close();
  try { execFileSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore', windowsHide: true }); } catch {}
  try { fs.rmSync(userData, { recursive: true, force: true }); } catch {}
}
