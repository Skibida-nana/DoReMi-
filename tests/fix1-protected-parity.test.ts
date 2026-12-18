import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const root = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(root, relPath), 'utf8');
}

describe('FIX1 Protected Feature & R19 Parity Safety Net', () => {
  it('preserves Static Waveform (HybridWaveformSeekBar) across MiniPlayer and DesktopMiniPlayer', () => {
    const hybrid = readSrc('src/renderer/src/components/HybridWaveformSeekBar.tsx');
    const mini = readSrc('src/renderer/src/components/MiniPlayer.tsx');
    const desktopMini = readSrc('src/renderer/src/components/DesktopMiniPlayerApp.tsx');

    assert.match(hybrid, /HybridWaveformSeekBar/);
    assert.match(mini, /HybridWaveformSeekBar/);
    assert.match(desktopMini, /HybridWaveformSeekBar/);
  });

  it('preserves NveSpectrumCanvas for Standard, Focus Vinyl, and Orbital 360° Spectrum', () => {
    const canvas = readSrc('src/renderer/src/components/NveSpectrumCanvas.tsx');
    const nowPlaying = readSrc('src/renderer/src/pages/NowPlayingPage.tsx');

    assert.match(canvas, /NveSpectrumCanvas/);
    assert.match(nowPlaying, /NveSpectrumCanvas/);
    assert.match(nowPlaying, /orbital-spectrum-toggle/);
    assert.match(nowPlaying, /btn-mode-orbital/);
    assert.match(nowPlaying, /btn-mode-focus/);
  });

  it('preserves System Theme synchronization across Main, Preload, and Renderer', () => {
    const sysAppearance = readSrc('src/main/services/system-appearance-service.ts');
    const preload = readSrc('src/preload/index.ts');
    const appTsx = readSrc('src/renderer/src/app/App.tsx');

    assert.match(sysAppearance, /nativeTheme/);
    assert.match(preload, /onSystemAppearanceChanged/);
    assert.match(appTsx, /effectiveThemeMode/);
  });

  it('preserves Google Drive, Year Recap, and IUR Update System together', () => {
    const settings = readSrc('src/renderer/src/pages/SettingsPage.tsx');
    const mainIdx = readSrc('src/main/index.ts');
    const builderYml = readSrc('electron-builder.yml');

    assert.match(settings, /GoogleDriveSettingsSection/);
    assert.match(settings, /UpdateSettingsSection/);
    assert.match(mainIdx, /UpdateService/);
    assert.match(mainIdx, /CloudDriveManager/);
    assert.match(mainIdx, /RecapService/);
    assert.match(builderYml, /addon\.node/);
    assert.match(builderYml, /provider:\s*github/);
  });
});
