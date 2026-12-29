import './bootstrap-tauri-api';
import { invoke } from '@tauri-apps/api/core';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from '../../src/renderer/src/app/App';
import { libraryStore } from '../../src/renderer/src/stores/library-store';
import { playerActions } from '../../src/renderer/src/stores/player-store';
import { uiStore } from '../../src/renderer/src/stores/ui-store';
import { MiniPlayerRoot } from './MiniPlayerRoot';
import { notTauriApi } from './api/tauri-adapter';
import './styles.css';

const params = new URLSearchParams(window.location.search);
const isMiniView = params.get('view') === 'mini';

const nativeAudioBootPromise = isMiniView
  ? Promise.resolve()
  : playerActions
      .initializeNativeAudio()
      .then(() => playerActions.setPlaybackEngineMode('native'))
      .catch(() => {});

async function applyQueryDirectivesForVerification() {
  if (isMiniView) return;
  let effectiveSearch = window.location.search;
  try {
    const cliQuery = await invoke<string | null>('get_startup_url_query');
    if (cliQuery && cliQuery.trim()) {
      const clean = cliQuery.trim().replace(/^\?/, '');
      effectiveSearch = `?${clean}`;
    }
  } catch {}
  const effectiveParams = new URLSearchParams(effectiveSearch);

  await nativeAudioBootPromise;
  await new Promise((r) => setTimeout(r, 750));

  const theme = effectiveParams.get('theme');
  if (theme === 'dark' || theme === 'light') {
    await uiStore.updatePreferences({ themeMode: theme, themeFollowSystem: false });
  }
  const route = effectiveParams.get('route');
  if (route === 'home' || route === 'library' || route === 'playlists' || route === 'now-playing' || route === 'settings' || route === 'audio-lab' || route === 'server') {
    uiStore.navigate(route);
  }
  const mode = effectiveParams.get('mode');
  if (mode === 'standard' || mode === 'focus' || mode === 'orbital') {
    uiStore.setNowPlayingMode(mode);
    setTimeout(() => uiStore.setNowPlayingMode(mode), 250);
    setTimeout(() => uiStore.setNowPlayingMode(mode), 650);
  }
  if (effectiveParams.get('queue') === 'open' && !uiStore.getSnapshot().isQueueOpen) {
    uiStore.toggleQueue();
  }
  if (effectiveParams.get('menu') === 'open') {
    setTimeout(() => {
      const menuBtn = document.querySelector<HTMLButtonElement>('[data-testid="btn-now-playing-more"]');
      menuBtn?.click();
    }, 450);
  }
  if (effectiveParams.get('seekPreview') === '1') {
    setTimeout(() => {
      const slider = document.querySelector<HTMLElement>('[data-testid="mini-player-waveform-seek"]');
      if (!slider) return;
      const rect = slider.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      slider.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: 'mouse',
          clientX: rect.left + rect.width * 0.25,
          clientY: y,
        })
      );
      setTimeout(() => {
        slider.dispatchEvent(
          new PointerEvent('pointermove', {
            bubbles: true,
            cancelable: true,
            pointerId: 1,
            pointerType: 'mouse',
            clientX: rect.left + rect.width * 0.72,
            clientY: y,
          })
        );
      }, 80);
    }, 800);
  }
  if (effectiveParams.get('autoplay') === '1') {
    const tracks = libraryStore.getSnapshot().tracks;
    let played = false;
    for (const candidate of tracks.slice(0, 12)) {
      const check = await window.losslessApi?.verifyTrack(candidate.id);
      if (check?.exists) {
        await playerActions.play(candidate.id);
        played = true;
        break;
      }
    }
    if (!played) {
      try {
        const fixtures = await notTauriApi.listFixtureFiles();
        const flac = fixtures.find((f) => f.toLowerCase().endsWith('.flac')) ?? fixtures[0];
        if (flac) {
          await notTauriApi.loadQueue([flac], 0, true);
        }
      } catch {}
    }
  }
  if (effectiveParams.get('smoke') === '1') {
    setTimeout(() => {
      const snap = uiStore.getSnapshot();
      void notTauriApi.reportRenderReady({
        route: snap.route,
        nowPlayingMode: snap.nowPlayingMode,
        themeMode: snap.preferences.themeMode,
        libraryTracks: libraryStore.getSnapshot().tracks.length,
        playlists: snap.playlists.length,
        electronPresent: false,
      });
    }, 800);
  }
}

void applyQueryDirectivesForVerification();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isMiniView ? <MiniPlayerRoot /> : <App />}
  </React.StrictMode>,
);
