import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ADB = 'D:\\DEV_STORAGE\\Android\\SDK\\platform-tools\\adb.exe';
const PKG = 'com.losslessplayer.android.debug';
const OUT_BASE = path.join(process.cwd(), 'docs', 'not-2.0', 'm05-m06-final-ui-hotfix', 'evidence', 'android');
const SHOT_DIR = path.join(OUT_BASE, 'screenshots');
const MOTION_DIR = path.join(OUT_BASE, 'motion');
const OUT_JSON = path.join(OUT_BASE, 'android-qa-metrics.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adb(args) {
  return execFileSync(ADB, args, { encoding: 'utf8', windowsHide: true, timeout: 20000 }).trim();
}

function screencap(filePath) {
  const buf = execFileSync(ADB, ['exec-out', 'screencap', '-p'], {
    windowsHide: true,
    timeout: 20000,
    maxBuffer: 16 * 1024 * 1024,
  });
  fs.writeFileSync(filePath, buf);
}

async function connectCdp() {
  const pids = adb(['shell', 'pidof', PKG]).split(/\s+/).filter(Boolean);
  assert.ok(pids.length > 0, 'Android app process not running');
  const pid = pids[0];
  adb(['forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`]);
  const resp = await fetch('http://127.0.0.1:9222/json');
  const targets = await resp.json();
  const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) || targets[0];
  assert.ok(page?.webSocketDebuggerUrl, 'No WebView CDP target found');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 1;
  const evalJs = (expression) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const onMsg = (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id !== id) return;
        ws.removeEventListener('message', onMsg);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result?.result?.value);
      };
      ws.addEventListener('message', onMsg);
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });

  return { ws, evalJs };
}

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(MOTION_DIR, { recursive: true });

  // Grant storage/audio permissions so MediaStore scan succeeds without prompt
  for (const perm of [
    'android.permission.READ_MEDIA_AUDIO',
    'android.permission.READ_EXTERNAL_STORAGE',
  ]) {
    try { adb(['shell', 'pm', 'grant', PKG, perm]); } catch {}
  }
  try {
    const files = adb(['shell', 'ls', '/sdcard/Music']).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    for (const f of files) {
      try {
        adb(['shell', 'am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE', '-d', `file:///sdcard/Music/${encodeURIComponent(f)}`]);
      } catch {}
    }
  } catch {}

  // Reset rotation to portrait
  adb(['shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0']);
  adb(['shell', 'settings', 'put', 'system', 'user_rotation', '0']);
  await sleep(600);

  const { ws, evalJs } = await connectCdp();
  try {
    // 1. Trigger library scan via losslessApi.rescanLibrary(), then pick a long multi-signal track (MultiSignal/Dynamic) and play it
    const setupInfo = await evalJs(`(async () => {
      const api = window.losslessApi;
      if (api?.rescanLibrary) {
        try { await api.rescanLibrary(); } catch {}
      }
      await new Promise(r => setTimeout(r, 1000));
      const snap = await api?.getLibrarySnapshot?.();
      const tracks = snap?.tracks || [];
      const target = tracks.find(t => /Dynamic/i.test((t.title || '') + ' ' + (t.filePath || '')))
        || tracks.find(t => /MultiSignal/i.test((t.title || '') + ' ' + (t.filePath || '')))
        || tracks[0];
      let waveformProbe = null;
      if (target && api?.getTrackWaveform) {
        try {
          const wf = await api.getTrackWaveform(target.id);
          waveformProbe = { ok: wf?.ok, len: wf?.peaks?.length ?? 0, reason: wf?.reason ?? null };
        } catch (e) {
          waveformProbe = { error: String(e) };
        }
      }
      document.querySelector('[data-testid="mobile-nav-library"]')?.click();
      await new Promise(r => setTimeout(r, 900));
      const rows = Array.from(document.querySelectorAll('[data-testid^="track-row-"], [role="row"], button, div'));
      const targetEl = target ? rows.find(el => (el.textContent || '').includes(target.title) && el.querySelectorAll('*').length < 15) : null;
      if (targetEl) {
        targetEl.click();
      } else {
        document.querySelector('[data-testid="library-play-all-btn"]')?.click();
      }
      await new Promise(r => setTimeout(r, 1200));
      // Skip 0-second silent synthetic stub tracks (track-*-flac) if selected
      for (let skip = 0; skip < 5; skip++) {
        const cur = document.querySelector('[data-testid="mini-player-title"]')?.textContent || '';
        if (!/track-\d+-flac/i.test(cur)) break;
        const nextBtn = document.querySelector('[data-testid="mini-player-next"], [aria-label*="Bài tiếp"], [aria-label*="Next"]');
        nextBtn?.click();
        await new Promise(r => setTimeout(r, 900));
      }
      const miniTitle = document.querySelector('[data-testid="mini-player-title"]')?.textContent || '';
      return {
        trackCount: tracks.length,
        targetTitle: target?.title || null,
        targetDurationMs: target?.durationMs || 0,
        waveformProbe,
        miniTitle: miniTitle.trim(),
        bottomInset: getComputedStyle(document.documentElement).getPropertyValue('--not-bottom-inset').trim(),
      };
    })()`);

    // Helper to navigate via UI buttons / bottom nav or hash/click
    const clickNav = async (labelRegex) => {
      return evalJs(`(() => {
        const btns = Array.from(document.querySelectorAll('button, a, [role="button"]'));
        const target = btns.find(b => ${labelRegex}.test((b.textContent || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('data-testid') || '')));
        if (target) { target.click(); return true; }
        return false;
      })()`);
    };

    // 2. Capture Library + MiniBar Dark + 4-frame motion burst
    await clickNav(/mobile-nav-library/i);
    await sleep(1000);
    screencap(path.join(SHOT_DIR, '01-android-minibar-library-dark.png'));
    for (let f = 1; f <= 4; f++) {
      await sleep(250);
      screencap(path.join(MOTION_DIR, `01-android-minibar-f${f}.png`));
    }

    // 3. Open Now Playing Standard + explicitly select btn-mode-standard + 4-frame motion burst
    await evalJs(`(() => {
      const miniTitle = document.querySelector('[data-testid="mini-player-title"], [data-testid="mini-player-artwork"]');
      miniTitle?.click();
    })()`);
    await sleep(900);
    const standardModeOk = await evalJs(`(() => {
      const b = document.querySelector('[data-testid="btn-mode-standard"]');
      b?.click();
      return Boolean(b);
    })()`);
    await sleep(1000);
    screencap(path.join(SHOT_DIR, '02-android-now-playing-standard-dark.png'));
    for (let f = 1; f <= 4; f++) {
      await sleep(250);
      screencap(path.join(MOTION_DIR, `02-android-now-playing-f${f}.png`));
    }

    // 4. Switch to Focus Vinyl via visible btn-mode-focus + ensure active playback at 3s + verify data-has-waveform="false" + 4-frame motion burst
    const focusClicked = await evalJs(`(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const btns = Array.from(document.querySelectorAll('[data-testid="btn-mode-focus"]'));
        const vis = btns.find(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) || btns[0];
        if (vis) {
          vis.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          vis.click();
        }
        await new Promise(r => setTimeout(r, 400));
        if (vis?.getAttribute('aria-pressed') === 'true' || document.querySelector('[data-testid="mobile-focus-curved-progress"]')) {
          return true;
        }
      }
      return false;
    })()`);
    await sleep(600);
    await evalJs(`(async () => {
      const api = window.losslessApi;
      if (api?.seek) {
        try { await api.seek(3); } catch {}
      }
    })()`);
    await sleep(700);
    const focusCheck = await evalJs(`(() => {
      const el = document.querySelector('[data-testid="mobile-focus-curved-progress"]');
      return el ? el.getAttribute('data-has-waveform') : 'missing';
    })()`);
    screencap(path.join(SHOT_DIR, '03-android-focus-vinyl-dark.png'));
    for (let f = 1; f <= 4; f++) {
      await sleep(250);
      screencap(path.join(MOTION_DIR, `03-android-focus-vinyl-f${f}.png`));
    }

    // 5. Landscape Focus Vinyl
    adb(['shell', 'settings', 'put', 'system', 'user_rotation', '1']);
    await sleep(1200);
    screencap(path.join(SHOT_DIR, '09-android-landscape-focus-vinyl.png'));
    adb(['shell', 'settings', 'put', 'system', 'user_rotation', '0']);
    await sleep(1000);

    // 6. Switch to Orbital
    await evalJs(`(() => {
      const btns = Array.from(document.querySelectorAll('[data-testid="btn-mode-orbital"]'));
      const vis = btns.find(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) || btns[0];
      vis?.click();
    })()`);
    await sleep(1200);
    screencap(path.join(SHOT_DIR, '04-android-orbital-dark.png'));

    // 7. Close Now Playing back to shell, then open Audio Lab via Profile -> Settings (Dark + Light)
    const backOk = await evalJs(`(() => { const b = document.querySelector('[data-testid="btn-now-playing-back"]'); b?.click(); return Boolean(b); })()`);
    await sleep(900);
    const profileOk = await evalJs(`(() => { const b = document.querySelector('[data-testid="mobile-nav-profile"]'); b?.click(); return Boolean(b); })()`);
    await sleep(800);
    const settingsOk = await evalJs(`(() => { const b = document.querySelector('[data-testid="profile-open-settings-btn"]'); b?.click(); return Boolean(b); })()`);
    await sleep(900);
    const audioNavOk = await evalJs(`(() => { const b = document.querySelector('[data-testid="settings-nav-audio"]'); b?.click(); return Boolean(b); })()`);
    await sleep(700);
    const audioLabBtnOk = await evalJs(`(() => { const b = document.querySelector('[data-testid="settings-open-audio-lab-btn"]'); b?.scrollIntoView(); b?.click(); return Boolean(b); })()`);
    await sleep(1200);
    const audioLabCheck = await evalJs(`(() => {
      const pageMounted = Boolean(document.querySelector('[data-testid="audio-lab-page"]'));
      const sp = document.querySelector('[data-testid="audio-lab-signal-path"]')?.textContent || '';
      const badge = document.querySelector('[data-testid="audio-lab-verification-badge"]')?.textContent || '';
      const inset = getComputedStyle(document.documentElement).getPropertyValue('--not-bottom-inset').trim();
      return { backOk: ${backOk}, profileOk: ${profileOk}, settingsOk: ${settingsOk}, audioNavOk: ${audioNavOk}, audioLabBtnOk: ${audioLabBtnOk}, pageMounted, signalPath: sp.trim(), badge: badge.trim(), bottomInset: inset, hasWindowsSharedMixer: sp.includes('Windows Shared Mixer') };
    })()`);
    screencap(path.join(SHOT_DIR, '05-android-audio-lab-dark.png'));

    // Toggle Light theme via real Settings UI, then navigate cleanly back to Audio Lab for 06-android-audio-lab-light
    await clickNav(/mobile-nav-profile/i);
    await sleep(600);
    await evalJs(`(() => { document.querySelector('[data-testid="profile-open-settings-btn"]')?.click(); })()`);
    await sleep(600);
    await evalJs(`(() => { document.querySelector('[data-testid="settings-nav-appearance"]')?.click(); })()`);
    await sleep(600);
    await evalJs(`(() => { document.querySelector('[data-testid="settings-theme-light"]')?.click(); })()`);
    await sleep(600);
    // Navigate via Profile -> Settings -> Audio -> Open Audio Lab (avoids mobile subpage hiding settings-nav)
    await clickNav(/mobile-nav-profile/i);
    await sleep(600);
    await evalJs(`(() => { document.querySelector('[data-testid="profile-open-settings-btn"]')?.click(); })()`);
    await sleep(600);
    await evalJs(`(() => { document.querySelector('[data-testid="settings-nav-audio"]')?.click(); })()`);
    await sleep(600);
    await evalJs(`(() => { document.querySelector('[data-testid="settings-open-audio-lab-btn"]')?.click(); })()`);
    await sleep(1100);
    const lightAudioLabMounted = await evalJs(`Boolean(document.querySelector('[data-testid="audio-lab-page"]'))`);
    screencap(path.join(SHOT_DIR, '06-android-audio-lab-light.png'));
    // Switch back to Dark theme via Settings UI
    await clickNav(/mobile-nav-profile/i);
    await sleep(500);
    await evalJs(`(() => { document.querySelector('[data-testid="profile-open-settings-btn"]')?.click(); })()`);
    await sleep(500);
    await evalJs(`(() => { document.querySelector('[data-testid="settings-nav-appearance"]')?.click(); })()`);
    await sleep(500);
    await evalJs(`(() => { document.querySelector('[data-testid="settings-theme-dark"]')?.click(); })()`);
    await sleep(500);

    // 8. Open Library -> Albums -> first Album Detail -> capture top & scrolled bottom
    await evalJs(`(() => { document.querySelector('[data-testid="mobile-nav-library"]')?.click(); })()`);
    await sleep(700);
    await evalJs(`(() => { document.querySelector('[data-testid="library-tab-albums"]')?.click(); })()`);
    await sleep(800);
    const albumCardFound = await evalJs(`(() => {
      const card = document.querySelector('[data-browse-id], [data-testid^="album-card-"]');
      card?.click();
      return Boolean(card);
    })()`);
    await sleep(1000);
    screencap(path.join(SHOT_DIR, '07-android-album-detail-dark.png'));
    await evalJs(`(() => {
      const main = document.querySelector('main');
      if (main) main.scrollTop = main.scrollHeight;
    })()`);
    await sleep(600);
    screencap(path.join(SHOT_DIR, '08-android-album-detail-scrolled-bottom.png'));

    const meminfo = adb(['shell', 'dumpsys', 'meminfo', PKG]);
    const totalLine = meminfo.split('\n').find((l) => l.includes('TOTAL'))?.trim() ?? '';
    const crashes = adb(['shell', 'logcat', '-d', '-s', 'AndroidRuntime:E']);

    const report = {
      capturedAt: new Date().toISOString(),
      device: 'NOT_Phone_QA (emulator-5554)',
      setupInfo,
      standardModeOk,
      focusClicked,
      focusHasWaveform: focusCheck,
      audioLabCheck,
      lightAudioLabMounted,
      albumCardFound,
      meminfoTotal: totalLine,
      fatalCrashes: crashes.includes('FATAL EXCEPTION') ? crashes : 'NONE',
    };
    fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));
    console.log('ANDROID EMULATOR QA COMPLETE:', report);
  } finally {
    ws.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
