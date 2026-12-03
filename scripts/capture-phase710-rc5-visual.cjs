// Run with Electron from repository root after `npm run build`:
//   Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
//   .\node_modules\electron\dist\electron.exe scripts/capture-phase710-rc5-visual.cjs
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const destination = path.resolve(
  process.argv[2] || 'qa/logs/phase710-adaptive-brand-personalization-rc5',
);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-p710-rc5-visual-'));
const music = path.join(temp, 'fixtures');
const wallpaperPath = path.join(temp, 'rc5-test-wallpaper.png');
const driver = path.resolve('out/main/index.js');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const screens = [];
const checks = {};
const failures = [];
const metrics = {};
let exitCode = 1;

app.setPath('userData', temp);
app.on('quit', () => {
  try {
    fs.rmSync(temp, { recursive: true, force: true });
  } catch {
    // Ignore Windows handle release timing
  }
  process.exit(exitCode);
});

function writeWaveFixture(filePath, freqHz = 440, durationSec = 16) {
  const sampleRate = 44100;
  const channels = 2;
  const bitsPerSample = 16;
  const totalSamples = sampleRate * durationSec;
  const dataSize = totalSamples * channels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * channels * 2, 28);
  buffer.writeUInt16LE(channels * 2, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < totalSamples; i += 1) {
    const sample = Math.round(Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 4500);
    const offset = 44 + i * 4;
    buffer.writeInt16LE(sample, offset);
    buffer.writeInt16LE(sample, offset + 2);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

async function waitFor(getValue, label, maxAttempts = 90) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const value = await getValue();
    if (value) return value;
    await pause(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function snapWindow(win, name, note, extra = {}) {
  await pause(380);
  const img = await win.webContents.capturePage();
  const outPath = path.join(destination, `${name}.png`);
  fs.writeFileSync(outPath, img.toPNG());
  const bounds = win.getContentBounds();
  screens.push({
    name,
    path: path.relative(process.cwd(), outPath).replace(/\\/g, '/'),
    width: bounds.width,
    height: bounds.height,
    note,
    ...extra,
  });
}

function sampleMetrics(label) {
  const appMetrics = app.getAppMetrics();
  let totalMb = 0;
  const byType = {};
  for (const m of appMetrics) {
    const mb = Math.round((m.memory.workingSetSize / 1024) * 100) / 100;
    totalMb += mb;
    byType[m.type] = Math.round(((byType[m.type] || 0) + mb) * 100) / 100;
  }
  metrics[label] = {
    totalWorkingSetMb: Math.round(totalMb * 100) / 100,
    byTypeMb: byType,
    processCount: appMetrics.length,
  };
}

async function createTestWallpaper(win) {
  const dataUrl = await win.webContents.executeJavaScript(`(() => {
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 720;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1280, 720);
    g.addColorStop(0, '#1e1b4b');
    g.addColorStop(0.42, '#7c3aed');
    g.addColorStop(0.75, '#db2777');
    g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 720);
    const rg = ctx.createRadialGradient(920, 220, 20, 920, 220, 420);
    rg.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
    rg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1280, 720);
    return c.toDataURL('image/png');
  })()`);
  fs.writeFileSync(wallpaperPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function main() {
  fs.mkdirSync(music, { recursive: true });
  fs.mkdirSync(destination, { recursive: true });

  const fixtures = [
    ['Midnight Resonance/01 - Đêm Mưa Lossless.wav', 440],
    ['Midnight Resonance/02 - Phố Đêm.wav', 494],
    ['Midnight Resonance/03 - Nốt Trầm.wav', 523],
    ['Analog Horizon/01 - Warm Vinyl.wav', 587],
    ['Analog Horizon/02 - Sóng Âm.wav', 659],
    ['Analog Horizon/03 - Ký Ức.wav', 698],
  ];
  for (const [rel, freq] of fixtures) {
    const trackPath = path.join(music, rel);
    writeWaveFixture(trackPath, freq);
    fs.writeFileSync(trackPath.replace(/\.wav$/, '.lrc'), [
      '[00:00.00]Đêm mưa trên phố nhỏ',
      '[00:03.00]Có một người đang đợi',
      '[00:03.00]Giữ nguyên lời hai dòng',
      '[00:07.00]Một câu hát cho ngày mai',
      '[00:11.00]Vẫn còn ngân trong gió',
    ].join('\n'));
  }

  let dialogCall = 0;
  dialog.showOpenDialog = async () => {
    dialogCall += 1;
    if (dialogCall === 1) {
      return { canceled: false, filePaths: [music] };
    }
    return { canceled: false, filePaths: [wallpaperPath] };
  };

  const mainWin = await waitFor(() => BrowserWindow.getAllWindows()[0], 'NỐT main window');
  mainWin.webContents.setAudioMuted(true);
  mainWin.setSize(1366, 768);
  mainWin.center();

  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("#root")?.childElementCount && window.losslessApi)').catch(() => false),
    'losslessApi ready',
  );

  await createTestWallpaper(mainWin);

  // Import music folder via losslessApi and reload so libraryStore hydrates cleanly
  await mainWin.webContents.executeJavaScript('window.losslessApi.importFolder()');
  await pause(900);
  mainWin.reload();

  await waitFor(
    () =>
      mainWin.webContents.executeJavaScript(
        'Boolean(document.querySelector("[data-testid=home-discovery-page]") && document.querySelector("[data-testid=home-quick-picks]"))',
      ).catch(() => false),
    'populated Home Discovery',
  );

  sampleMetrics('frosted-default');
  await snapWindow(mainWin, '01-home-default-frosted', 'Home Discovery — Frosted Glass Default (30% / 12px / 20%)');

  const applyPrefsAndWait = async (partial, checkExpr, label) => {
    await mainWin.webContents.executeJavaScript(`(async () => {
      const updated = await window.losslessApi.updatePreferences(${JSON.stringify(partial)});
      localStorage.setItem('doremi_personalization_prefs_v1', JSON.stringify(updated));
    })()`);
    mainWin.reload();
    await pause(550);
    await waitFor(
      () => mainWin.webContents.executeJavaScript(checkExpr).catch(() => false),
      label,
    );
  };

  // Crystal preset
  await applyPrefsAndWait(
    { appearancePreset: 'crystal', surfaceOpacity: 0.14, backgroundBlurPx: 4, backgroundOverlayOpacity: 0.10 },
    `Boolean(document.querySelector("[data-testid=home-discovery-page]")) && document.querySelector("[data-testid=app-ambient-backdrop]")?.parentElement?.style.getPropertyValue("--glass-opacity").trim() === "0.14"`,
    'Home after crystal',
  );
  sampleMetrics('crystal');
  await snapWindow(mainWin, '02-home-crystal', 'Home Discovery — Crystal Preset (14% / 4px / 10%)');

  // Ambient preset
  await applyPrefsAndWait(
    { appearancePreset: 'ambient', surfaceOpacity: 0.45, backgroundBlurPx: 22, backgroundOverlayOpacity: 0.26 },
    `Boolean(document.querySelector("[data-testid=home-discovery-page]")) && document.querySelector("[data-testid=app-ambient-backdrop]")?.parentElement?.style.getPropertyValue("--glass-opacity").trim() === "0.45"`,
    'Home after ambient',
  );
  sampleMetrics('ambient');
  await snapWindow(mainWin, '03-home-ambient', 'Home Discovery — Ambient Preset (45% / 22px / 26%)');

  // Solid preset
  await applyPrefsAndWait(
    { appearancePreset: 'solid', surfaceOpacity: 0.94, backgroundBlurPx: 0, backgroundOverlayOpacity: 0.45 },
    `Boolean(document.querySelector("[data-testid=home-discovery-page]")) && document.querySelector("[data-testid=app-ambient-backdrop]")?.parentElement?.style.getPropertyValue("--glass-opacity").trim() === "0.94"`,
    'Home after solid',
  );
  sampleMetrics('solid');
  await snapWindow(mainWin, '04-home-solid', 'Home Discovery — Solid Preset (94% / 0px / 45%)');

  // Restore Frosted & navigate to Library
  await applyPrefsAndWait(
    { appearancePreset: 'frosted', surfaceOpacity: 0.30, backgroundBlurPx: 12, backgroundOverlayOpacity: 0.20 },
    `Boolean(document.querySelector("[data-testid=sidebar-nav-library]"))`,
    'Sidebar nav-library',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=sidebar-nav-library]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=library-play-all-btn]"))').catch(() => false),
    'Library page',
  );
  await snapWindow(mainWin, '05-library-frosted', 'Library — Frosted Glass Default');
  const evaluate = (script) => mainWin.webContents.executeJavaScript(script);
  const key = async (keyCode, modifiers = []) => {
    mainWin.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
    mainWin.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
    await pause(80);
  };
  const sortSelector = '[aria-label="Sắp xếp bài hát"]';
  await evaluate('document.querySelector("[data-testid=library-filter-toggle-btn]").click()');
  await waitFor(() => evaluate(`Boolean(document.querySelector(${JSON.stringify(sortSelector)}))`), 'Library filter controls');
  await evaluate(`document.querySelector(${JSON.stringify(sortSelector)}).focus()`);
  await key('Space');
  await key('End');
  checks.selectExposesActiveOption = await evaluate(`(() => {
    const trigger = document.activeElement;
    const item = document.getElementById(trigger.getAttribute('aria-activedescendant'));
    return trigger.getAttribute('role') === 'combobox' && item?.matches('[role=option]')
      && document.getElementById(trigger.getAttribute('aria-controls'))?.contains(item);
  })()`);
  await key('Escape');
  checks.selectEscapeRetainsFocus = await evaluate(`document.activeElement.matches(${JSON.stringify(sortSelector)})
    && !document.querySelector('[role=listbox]')`);
  await key('Space');
  await key('Tab');
  checks.selectTabDismisses = await evaluate(`!document.activeElement.matches(${JSON.stringify(sortSelector)})
    && !document.querySelector('[role=listbox]')`);
  await evaluate(`document.querySelector(${JSON.stringify(sortSelector)}).focus()`);
  const originalSort = await evaluate('document.activeElement.innerText');
  await key('Space');
  await key('End');
  await key('Enter');
  checks.selectCommitsAndRestoresFocus = await evaluate(`document.activeElement.matches(${JSON.stringify(sortSelector)})
    && document.activeElement.innerText !== ${JSON.stringify(originalSort)}
    && !document.querySelector('[role=listbox]')`);
  for (const [name, passed] of Object.entries(checks)) {
    if (name.startsWith('select') && !passed) failures.push(name);
  }
  const favorite = '[data-testid^=library-row-actions-] button[title="Yêu thích"]';
  await evaluate(`document.querySelector(${JSON.stringify(favorite)}).focus()`);
  await key('Space');
  checks.libraryRowKeyboardActionDoesNotPlay = await evaluate(`(() => {
    const active = document.activeElement;
    return active.title === 'Bỏ yêu thích'
      && document.querySelector('[data-testid=mini-player-title]').textContent.includes('Chưa phát bài hát');
  })()`);
  if (!checks.libraryRowKeyboardActionDoesNotPlay) failures.push('libraryRowKeyboardActionDoesNotPlay');
  mainWin.setContentSize(960, 600);
  await waitFor(() => evaluate('innerWidth === 960 && innerHeight === 600'), '960×600 CSS viewport');
  checks.compactLibraryLastActionReachable = await evaluate(`(() => {
    const list = [...document.querySelectorAll('[data-testid^=library-row-actions-]')];
    const button = list.at(-1).querySelector('button[title^="Xóa khỏi thư viện"]');
    button.focus();
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const { left, width, top, height } = button.getBoundingClientRect();
    const main = document.querySelector('main');
    return document.activeElement === button
      && document.elementFromPoint(left + width / 2, top + height / 2)?.closest('button') === button
      && main.scrollWidth === main.clientWidth;
  })()`);
  if (!checks.compactLibraryLastActionReachable) failures.push('compactLibraryLastActionReachable');
  mainWin.setSize(1366, 768);
  mainWin.center();

  // Profile & Personalization + import Custom Wallpaper
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=sidebar-profile-avatar-btn]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=glass-personalization-controls]"))').catch(() => false),
    'Profile personalization controls',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=upload-custom-bg-btn]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=app-custom-background-layer]"))').catch(() => false),
    'Custom wallpaper layer active',
  );
  sampleMetrics('custom-wallpaper-frosted');
  await snapWindow(mainWin, '06-profile-personalization', 'Profile & Personalization — Custom Wallpaper + Glass UI Controls');

  const sliders = [
    ['surface-opacity-slider', 8],
    ['background-blur-slider', 40],
    ['background-overlay-slider', 0],
  ];
  for (const [id, value] of sliders) {
    await evaluate(`(() => {
      const input = document.querySelector('[data-testid="${id}"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '${value}');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
  }
  const expectedPreferences = `(async () => {
    const saved = await window.losslessApi.getPreferences();
    return saved.surfaceOpacity === 0.08 && saved.backgroundBlurPx === 40
      && saved.backgroundOverlayOpacity === 0 && saved.appearancePreset === 'custom';
  })()`;
  const expectedRendering = `(() => {
    const layers = document.querySelector('[data-testid=app-custom-background-layer]');
    const backdrop = document.querySelector('[data-testid=app-ambient-backdrop]');
    return layers?.querySelector('img')?.style.filter === 'blur(40px)'
      && getComputedStyle(backdrop).getPropertyValue('--glass-opacity').trim() === '0.08'
      && layers.querySelector('[data-testid=app-background-overlay]').style.backgroundColor.endsWith(', 0)');
  })()`;
  await waitFor(() => evaluate(expectedPreferences), 'independent sliders persisted via controls');
  checks.slidersUpdateRenderedMaterial = await evaluate(expectedRendering);
  mainWin.reload();
  await waitFor(() => evaluate(expectedRendering).catch(() => false), 'custom wallpaper and glass material after reload');
  checks.slidersReloadFromPersistence = await evaluate(expectedPreferences);
  for (const [name, passed] of Object.entries(checks)) {
    if (name.startsWith('sliders') && !passed) failures.push(name);
  }
  await evaluate(`document.querySelector('[data-testid=sidebar-profile-avatar-btn]').click()`);
  await waitFor(() => evaluate(`Boolean(document.querySelector('[data-testid=reset-appearance-effects-btn]'))`), 'reset appearance');
  await evaluate(`document.querySelector('[data-testid=reset-appearance-effects-btn]').click()`);
  await waitFor(() => evaluate(`(async () => {
    const saved = await window.losslessApi.getPreferences();
    return saved.appearancePreset === 'frosted' && saved.surfaceOpacity === 0.30
      && saved.backgroundBlurPx === 12 && saved.backgroundOverlayOpacity === 0.20;
  })()`), 'Frosted defaults after reset');
  checks.appearanceResetRestoresDefaults = true;

  // Home with Custom Wallpaper (Dark)
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=sidebar-nav-home]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=home-discovery-page]"))').catch(() => false),
    'Home with custom wallpaper',
  );
  await snapWindow(mainWin, '07-home-custom-bg-dark', 'Home Discovery — Custom Wallpaper + Dark Frosted Glass');

  // Library with Custom Wallpaper + Crystal (High Transparency)
  await applyPrefsAndWait(
    { appearancePreset: 'crystal', surfaceOpacity: 0.14, backgroundBlurPx: 4, backgroundOverlayOpacity: 0.10 },
    `Boolean(document.querySelector("[data-testid=sidebar-nav-library]"))`,
    'Nav library after reload',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=sidebar-nav-library]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=library-play-all-btn]")) && Boolean(document.querySelector("[data-testid=app-custom-background-layer] img")?.complete)').catch(() => false),
    'Library with custom wallpaper',
  );
  await snapWindow(mainWin, '08-library-custom-bg-dark', 'Library — Custom Wallpaper + Crystal (14% Opacity)');

  // Home with Custom Wallpaper + Light Theme
  await applyPrefsAndWait(
    { themeMode: 'light', themeFollowSystem: false, appearancePreset: 'frosted', surfaceOpacity: 0.30, backgroundBlurPx: 12, backgroundOverlayOpacity: 0.20 },
    `Boolean(document.querySelector("[data-testid=sidebar-nav-home]"))`,
    'Sidebar nav-home for Light theme',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=sidebar-nav-home]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('document.documentElement.dataset.theme === "light" && Boolean(document.querySelector("[data-testid=home-discovery-page]"))').catch(() => false),
    'Home Light theme',
  );
  await snapWindow(mainWin, '09-home-custom-bg-light', 'Home Discovery — Custom Wallpaper + Light Theme');
  const caption = '[data-testid=home-quick-picks] .lp-wallpaper-caption';
  const captionSample = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(caption)});
    const { x, y, width, height } = el.getBoundingClientRect();
    const color = getComputedStyle(el).color.match(/\\d+/g).map(Number);
    el.style.color = 'transparent';
    return { x, y, width, height, color, viewportWidth: innerWidth };
  })()`);
  try {
    const background = await mainWin.webContents.capturePage();
    const { width: imageWidth } = background.getSize();
    const pixels = background.toBitmap();
    const scale = imageWidth / captionSample.viewportWidth;
    const luminance = ([r, g, b]) => {
      const linear = (byte) => {
        const channel = byte / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    };
    const foreground = luminance(captionSample.color);
    const ratios = [0.1, 0.3, 0.5, 0.7, 0.9].map((point) => {
      const y = Math.round((captionSample.y + captionSample.height / 2) * scale);
      const x = Math.round((captionSample.x + captionSample.width * point) * scale);
      const offset = (y * imageWidth + x) * 4;
      const bg = luminance([pixels[offset + 2], pixels[offset + 1], pixels[offset]]);
      return (Math.max(foreground, bg) + 0.05) / (Math.min(foreground, bg) + 0.05);
    });
    metrics.lightWallpaperCaptionContrast = ratios.map((ratio) => Number(ratio.toFixed(2)));
    checks.lightWallpaperCaptionContrast = ratios.every((ratio) => ratio >= 4.5);
    if (!checks.lightWallpaperCaptionContrast) failures.push('lightWallpaperCaptionContrast');
  } finally {
    await evaluate(`document.querySelector(${JSON.stringify(caption)})?.style.removeProperty('color')`);
  }

  // Back to Dark, check Protected Playlists Gallery
  await applyPrefsAndWait(
    { themeMode: 'dark', themeFollowSystem: false },
    `document.documentElement.dataset.theme === "dark" && Boolean(document.querySelector("[data-testid=sidebar-nav-playlists]"))`,
    'Nav playlists',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=sidebar-nav-playlists]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=playlists-page]"))').catch(() => false),
    'Protected Playlists Gallery',
  );
  checks.playlistsExcludedCustomWallpaper = await mainWin.webContents.executeJavaScript(
    '!document.querySelector("[data-testid=app-custom-background-layer]")',
  );
  if (!checks.playlistsExcludedCustomWallpaper) {
    failures.push('Custom wallpaper leaked into Protected Playlists Gallery');
  }
  await snapWindow(mainWin, '10-playlists-protected', 'Protected Editorial Playlist Gallery (Custom Wallpaper Excluded)');

  // Start playback from a real Quick Pick item and check Dual-Tone Now Playing & Focus Vinyl
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=sidebar-nav-home]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid^=quick-pick-item-] button")) && Boolean(document.querySelector("[data-testid=app-custom-background-layer] img")?.complete)').catch(() => false),
    'Quick pick track & custom wallpaper return',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid^=quick-pick-item-] button").click()');
  await waitFor(() => evaluate(
    'document.querySelector("[data-testid=mini-player-play-pause-btn]")?.getAttribute("aria-label") === "Tạm dừng"',
  ), 'Quick Pick playing');
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=sidebar-nav-now-playing]")?.click() || document.querySelector("[data-testid=mini-player-open-now-playing]")?.click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=now-playing-diagonal-backdrop]"))').catch(() => false),
    'Now Playing page',
  );
  checks.nowPlayingExcludedCustomWallpaper = await mainWin.webContents.executeJavaScript(
    '!document.querySelector("[data-testid=app-custom-background-layer]")',
  );
  if (!checks.nowPlayingExcludedCustomWallpaper) {
    failures.push('Custom wallpaper leaked into Protected Dual-Tone Now Playing');
  }
  await snapWindow(mainWin, '11-now-playing-dual-tone', 'Protected Dual-Tone Now Playing (Active Playback)');

  const clickTestId = (id) => evaluate(`document.querySelector('[data-testid="${id}"]')?.click()`);
  await clickTestId('now-playing-tab-lyrics');
  await clickTestId('btn-edit-lyrics');
  await waitFor(() => evaluate('Boolean(document.querySelector("[data-testid=lyrics-encoding-select]"))'), 'Lyrics editor');
  await clickTestId('lyrics-encoding-select');
  await waitFor(() => evaluate('Boolean(document.querySelector("[role=listbox]"))'), 'Lyrics encoding listbox');
  const point = await evaluate(`(() => {
    const option = document.querySelector('[role=listbox] [role=option]:nth-child(2)');
    const { x, y, width, height } = option.getBoundingClientRect();
    return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
  })()`);
  checks.selectClickableAboveModal = await evaluate(
    `Boolean(document.elementFromPoint(${point.x}, ${point.y})?.closest('[role=option]'))`,
  );
  if (!checks.selectClickableAboveModal) failures.push('selectClickableAboveModal');
  mainWin.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point });
  mainWin.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point });
  await pause(100);
  checks.selectClosesAfterModalClick = await evaluate(
    '!document.querySelector("[role=listbox]") && Boolean(document.querySelector("[data-testid=lyrics-editor-modal]"))',
  );
  if (!checks.selectClosesAfterModalClick) failures.push('selectClosesAfterModalClick');
  await evaluate('document.querySelector("[data-testid=lyrics-editor-modal] button[aria-label=Đóng]")?.click()');
  if (await evaluate('Boolean(document.querySelector("[data-testid=lyrics-editor-modal]"))')) {
    await evaluate(`[...document.querySelectorAll('[data-testid=lyrics-editor-modal] button')]
      .find((button) => button.innerText.trim() === 'Hủy')?.click()`);
  }

  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=btn-header-focus-mode]")?.click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=now-playing-focus-showcase]")?.getAttribute("aria-hidden") === "false"').catch(() => false),
    'Focus Vinyl showcase active',
  );
  await waitFor(() => evaluate(
    'Boolean(document.querySelector("[data-testid=focus-minimal-lyrics] [data-lyric-index]"))',
  ).catch(() => false), 'Vietnamese lyrics rendered in the Focus arc');
  checks.focusLyricsRenderedWithFixture = true;
  await pause(1050);
  await snapWindow(mainWin, '12-now-playing-focus-vinyl', 'Protected Immersive Focus Vinyl (Active Playback)');

  // Responsive 960x600 on Home
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=sidebar-nav-home]")?.click()');
  mainWin.setContentSize(960, 600);
  mainWin.center();
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=home-discovery-page]"))'),
    'Home 960x600',
  );
  await snapWindow(mainWin, '13-responsive-960x600', 'Responsive 960x600 — Home Discovery with Custom Wallpaper');

  await evaluate('document.querySelector("[data-testid=enter-desktop-mini-btn]").click()');
  const miniWin = await waitFor(() => BrowserWindow.getAllWindows().find((win) => win !== mainWin
    && win.webContents.getURL().includes('mini-player.html')), 'separate NỐT Mini window');
  const miniEvaluate = (script) => miniWin.webContents.executeJavaScript(script);
  await waitFor(() => miniEvaluate(
    'document.querySelector("[data-testid=mini-play-btn]")?.getAttribute("aria-label") === "Tạm dừng"',
  ).catch(() => false), 'NỐT Mini hydrated from active playback');
  await miniEvaluate('document.querySelector("[data-testid=mini-play-btn]").click()');
  await waitFor(() => evaluate(
    'document.querySelector("[data-testid=mini-player-play-pause-btn]")?.getAttribute("aria-label") === "Phát nhạc"',
  ), 'Pause in NỐT Mini reached main renderer');
  await miniEvaluate('document.querySelector("[data-testid=mini-play-btn]").click()');
  await waitFor(() => evaluate(
    'document.querySelector("[data-testid=mini-player-play-pause-btn]")?.getAttribute("aria-label") === "Tạm dừng"',
  ), 'Resume in NỐT Mini reached main renderer');
  checks.desktopMiniSharesPlayback = true;
  await miniEvaluate('document.querySelector("[data-testid=mini-restore-btn]").click()');
  await waitFor(() => !mainWin.isMinimized(), 'Restore from NỐT Mini');

  fs.writeFileSync(
    path.join(destination, 'manifest.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), checks, metrics, failures, screens }, null, 2),
  );
  exitCode = failures.length === 0 ? 0 : 1;
}

require(driver);

app.whenReady()
  .then(main)
  .catch((err) => {
    failures.push(err instanceof Error ? err.message : String(err));
    fs.mkdirSync(destination, { recursive: true });
    fs.writeFileSync(
      path.join(destination, 'manifest.json'),
      JSON.stringify({ generatedAt: new Date().toISOString(), checks, metrics, failures, screens }, null, 2),
    );
    exitCode = 1;
  })
  .finally(() => {
    app.quit();
  });
