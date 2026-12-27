import './bootstrap-tauri-api';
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
  await nativeAudioBootPromise;
  await new Promise((r) => setTimeout(r, 450));

  const theme = params.get('theme');
  if (theme === 'dark' || theme === 'light') {
    await uiStore.updatePreferences({ themeMode: theme, themeFollowSystem: false });
  }
  const route = params.get('route');
  if (route === 'home' || route === 'library' || route === 'playlists' || route === 'now-playing' || route === 'settings' || route === 'audio-lab' || route === 'server') {
    uiStore.navigate(route);
  }
  const mode = params.get('mode');
  if (mode === 'standard' || mode === 'focus' || mode === 'orbital') {
    uiStore.setNowPlayingMode(mode);
  }
  if (params.get('queue') === 'open' && !uiStore.getSnapshot().isQueueOpen) {
    uiStore.toggleQueue();
  }
  if (params.get('autoplay') === '1') {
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
  if (params.get('smoke') === '1') {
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
    }, 600);
  }
}

void applyQueryDirectivesForVerification();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isMiniView ? <MiniPlayerRoot /> : <App />}
  </React.StrictMode>,
);
