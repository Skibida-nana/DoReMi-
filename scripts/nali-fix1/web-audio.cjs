/* Run with electron scripts/nali-fix1/web-audio.cjs <report.json>. */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildSync } = require('esbuild');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nali-webaudio-'));
app.setPath('userData', profile);

async function measure() {
  const rate = 48000;
  const frame = 12800;
  const ctx = new OfflineAudioContext(1, frame * 3, rate);
  const source = ctx.createBufferSource();
  source.buffer = ctx.createBuffer(1, ctx.length, rate);
  // A constant plateau isolates the switch transient from the source slope.
  source.buffer.getChannelData(0).fill(0.25);
  const graph = new Dsp.AudioDspGraph({}, () => ({
    get currentTime() { return ctx.currentTime; },
    sampleRate: rate, state: 'running', destination: ctx.destination,
    createMediaElementSource: () => source,
    createGain: () => ctx.createGain(),
    createBiquadFilter: () => ctx.createBiquadFilter(),
  }));
  const settings = graph.getSettings();
  settings.enabled = true;
  const slot = settings.slots.A;
  slot.mode = 'parametric';
  slot.autoHeadroom = false;
  slot.parametricBands.forEach(b => { b.enabled = false; });
  Object.assign(slot.parametricBands[0], { enabled: true, type: 'highpass', frequencyHz: 1000, q: 0.707 });
  graph.setUserVolume(1);
  graph.setSettings(settings);
  if (!await graph.ensureInitialized()) throw Error('DSP graph failed');
  source.start();
  const toggle = ctx.suspend(frame / rate).then(async () => {
    graph.setSettings({ ...settings, enabled: false });
    await ctx.resume();
  });
  const rendered = await ctx.startRendering();
  await toggle;
  const pcm = rendered.getChannelData(0);
  let maxStep = 0, differenceEnergy = 0, peak = 0;
  for (let i = frame; i < frame + 2400; ++i) {
    const delta = pcm[i] - pcm[i - 1];
    maxStep = Math.max(maxStep, Math.abs(delta));
    differenceEnergy += delta * delta;
    peak = Math.max(peak, Math.abs(pcm[i]));
  }
  const settled = pcm[frame + 2400];
  return { rate, frame, maxStep, differenceEnergy, peak, settled, passed:
    Math.abs(pcm[frame - 1]) < 0.001 && Math.abs(settled - 0.25) < 0.001 &&
    maxStep < 0.001 && peak <= 0.251 };
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
  await win.loadURL('about:blank');
  const bundle = buildSync({ entryPoints: ['src/renderer/src/player/audio-dsp.ts'], bundle: true,
    write: false, format: 'iife', globalName: 'Dsp', platform: 'browser' });
  const result = await win.webContents.executeJavaScript(bundle.outputFiles[0].text + '\n(' + measure.toString() + ')()');
  fs.writeFileSync(process.argv[2], JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
  app.exit(result.passed ? 0 : 1);
}).catch(err => { console.error(err); app.exit(2); });
