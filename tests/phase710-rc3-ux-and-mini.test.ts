import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { INITIAL_MINI_PLAYER_SNAPSHOT } from '../src/shared/types/mini-player';

const repoRoot = path.resolve(import.meta.dirname, '..');

test('RC2-01 & RC2-10: Mini Player enforces transparent root and translucent glass capsule', () => {
  const html = fs.readFileSync(path.join(repoRoot, 'src/renderer/mini-player.html'), 'utf8');
  const css = fs.readFileSync(path.join(repoRoot, 'src/renderer/src/styles/index.css'), 'utf8');
  const winMgr = fs.readFileSync(path.join(repoRoot, 'src/main/windows/mini-player-window.ts'), 'utf8');
  const appTsx = fs.readFileSync(path.join(repoRoot, 'src/renderer/src/components/DesktopMiniPlayerApp.tsx'), 'utf8');

  assert.match(html, /#mini-player-root[\s\S]*background:\s*transparent\s*!important/);
  assert.match(css, /html:has\(#mini-player-root\)[\s\S]*background:\s*transparent\s*!important/);
  assert.match(winMgr, /transparent:\s*true/);
  assert.match(winMgr, /backgroundColor:\s*'#00000000'/);
  assert.match(winMgr, /hasShadow:\s*false/);
  assert.match(appTsx, /rgba\(14,\s*16,\s*24,\s*0\.78\)/);
  assert.match(appTsx, /rgba\(246,\s*247,\s*251,\s*0\.82\)/);
});

test('RC2-08: Ultra Compact lifecycle prevents spurious hide on mainWindow show or OS minimize', () => {
  const mainIndex = fs.readFileSync(path.join(repoRoot, 'src/main/index.ts'), 'utf8');
  const winMgr = fs.readFileSync(path.join(repoRoot, 'src/main/windows/mini-player-window.ts'), 'utf8');

  assert.doesNotMatch(mainIndex, /mainWindow\.on\('show',\s*\(\)\s*=>\s*\{\s*miniPlayerManager\?\.handleMainWindowRestore\(\)/);
  assert.match(winMgr, /openedByAutoMinimize/);
  assert.match(winMgr, /setAlwaysOnTop\(this\.alwaysOnTop,\s*'pop-up-menu'\)/);
  assert.match(winMgr, /prevented-unexpected-minimize/);
  assert.match(winMgr, /render-process-gone/);
});

test('RC2-09: Mini Player synchronizes Now Playing dynamic palette and rejects stale generations', () => {
  assert.equal(typeof INITIAL_MINI_PLAYER_SNAPSHOT.accentHex, 'string');
  assert.equal(typeof INITIAL_MINI_PLAYER_SNAPSHOT.secondaryHex, 'string');
  assert.equal(typeof INITIAL_MINI_PLAYER_SNAPSHOT.glowRgb, 'string');
  assert.equal(typeof INITIAL_MINI_PLAYER_SNAPSHOT.dynamicColorsEnabled, 'boolean');

  const bridge = fs.readFileSync(path.join(repoRoot, 'src/renderer/src/player/mini-player-bridge.ts'), 'utf8');
  const appTsx = fs.readFileSync(path.join(repoRoot, 'src/renderer/src/components/DesktopMiniPlayerApp.tsx'), 'utf8');
  const winMgr = fs.readFileSync(path.join(repoRoot, 'src/main/windows/mini-player-window.ts'), 'utf8');
  const regIpc = fs.readFileSync(path.join(repoRoot, 'src/main/ipc/register-ipc.ts'), 'utf8');

  assert.match(bridge, /uiStore\.getPaletteForTrack\(track\.id\)/);
  assert.match(bridge, /glowRgb:\s*activePalette\.glowRgb/);
  assert.match(winMgr, /snapshotSeq\s*\+=\s*1/);
  assert.match(winMgr, /mini-player\.cjs/);
  assert.match(regIpc, /event\.senderFrame\s*===\s*mainWin\.webContents\.mainFrame/);
  assert.match(regIpc, /secondaryHex:/);
  assert.match(regIpc, /glowRgb:/);
  assert.match(appTsx, /incoming\.generation < latestGenRef\.current/);
});

test('RC2-11: HomeEditorialTypography avoids overflow-x-hidden + overflow-y-visible scrollbar coercion', () => {
  const typo = fs.readFileSync(path.join(repoRoot, 'src/renderer/src/components/HomeEditorialTypography.tsx'), 'utf8');
  assert.doesNotMatch(typo, /overflow-x-hidden\s+overflow-y-visible/);
  assert.match(typo, /overflow-x-clip\s+overflow-y-visible/);
});

test('RC2-12: Restored classic dark-violet vinyl brand identity and icons while preserving NỐT display name', () => {
  const artwork = fs.readFileSync(path.join(repoRoot, 'src/renderer/src/assets/default-artwork.ts'), 'utf8');
  const about = fs.readFileSync(path.join(repoRoot, 'src/renderer/src/features/about/AboutSection.tsx'), 'utf8');
  assert.match(artwork, /#352B52/);
  assert.match(artwork, /#8A6FD4/);
  assert.doesNotMatch(about, /#EAE4D8/);
  assert.ok(fs.statSync(path.join(repoRoot, 'build/icon.ico')).size > 1000);
  assert.ok(fs.statSync(path.join(repoRoot, 'build/tray.ico')).size > 500);
});

test('RC2-14: TopHeader removes upper-right toolbar and custom window controls', () => {
  const header = fs.readFileSync(path.join(repoRoot, 'src/renderer/src/components/TopHeader.tsx'), 'utf8');
  assert.doesNotMatch(header, /<Minus\b/);
  assert.doesNotMatch(header, /<Square\b/);
  assert.doesNotMatch(header, /toggleQueue/);
  assert.doesNotMatch(header, /navigate\('settings'\)/);
  assert.match(header, /uiStore\.canGoBack\(\)/);
  assert.match(header, /uiStore\.canGoForward\(\)/);
});
