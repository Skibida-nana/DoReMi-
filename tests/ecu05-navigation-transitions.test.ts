import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

async function readSrc(relPath: string): Promise<string> {
  return fs.readFile(path.resolve(ROOT, relPath), 'utf8');
}

test('ECU-05.1: motion-tokens.css defines GPU-composited navigation, overlay, modal, drawer, toast & background transitions with reduced-motion overrides', async () => {
  const css = await readSrc('src/renderer/src/styles/motion-tokens.css');
  for (const cls of [
    '.not-page-enter',
    '.not-overlay-enter',
    '.not-modal-backdrop-enter',
    '.not-modal-enter',
    '.not-drawer-enter',
    '.not-drawer-exit',
    '.not-toast-enter',
    '.not-search-results-enter',
    '.not-bg-crossfade',
  ]) {
    assert.ok(css.includes(cls), `motion-tokens.css missing ${cls}`);
  }
  assert.ok(
    css.includes(":root[data-motion-mode='reduced'] .not-page-enter"),
    'reduced motion must disable page-enter animation',
  );
  assert.ok(
    css.includes(":root[data-motion-mode='lite'] .not-page-enter"),
    'lite motion must simplify page-enter to fade-only',
  );
});

test('ECU-05.2: App.tsx wraps active page with non-blocking page transition, preloads custom backgrounds, and animates toasts', async () => {
  const app = await readSrc('src/renderer/src/app/App.tsx');
  assert.ok(app.includes('data-testid="app-page-transition"'));
  assert.ok(app.includes('className={isNowPlaying ? \'not-page-enter h-full w-full\' : \'not-page-enter\'}'));
  assert.ok(app.includes('const preloader = new Image()'), 'custom background must preload before swap');
  assert.ok(app.includes('not-bg-crossfade'));
  assert.ok(app.includes('not-toast-enter'));
});

test('ECU-05.3: Overlays, CustomSelect, QueueDrawer, Sidebar, SearchPage, and Modals reuse tokenized ECU-05 classes', async () => {
  const [overlay, customSelect, queueDrawer, sidebar, searchPage, playlistModal, metadataModal, sourcesModal, spectrumModal] =
    await Promise.all([
      readSrc('src/renderer/src/components/OverlayLayer.tsx'),
      readSrc('src/renderer/src/components/CustomSelect.tsx'),
      readSrc('src/renderer/src/components/QueueDrawer.tsx'),
      readSrc('src/renderer/src/components/Sidebar.tsx'),
      readSrc('src/renderer/src/pages/SearchPage.tsx'),
      readSrc('src/renderer/src/components/PlaylistPickerModal.tsx'),
      readSrc('src/renderer/src/components/TrackMetadataModal.tsx'),
      readSrc('src/renderer/src/components/LibrarySourcesAndMissingModal.tsx'),
      readSrc('src/renderer/src/components/AudioSpectrumAnalyzerModal.tsx'),
    ]);

  assert.ok(overlay.includes('not-overlay-enter'));
  assert.ok(customSelect.includes('not-overlay-enter'));
  assert.ok(customSelect.includes("transformOrigin: 'top center'"));
  assert.ok(queueDrawer.includes('not-drawer-enter'));
  assert.ok(queueDrawer.includes('not-drawer-exit'));
  assert.ok(queueDrawer.includes('pointer-events-none'), 'closing queue drawer must not block pointer events');
  assert.ok(sidebar.includes('not-icon-btn'));
  assert.ok(sidebar.includes('not-interactive'));
  assert.ok(searchPage.includes('not-search-results-enter'));
  assert.ok(playlistModal.includes('not-modal-enter') && playlistModal.includes('not-modal-backdrop-enter'));
  assert.ok(metadataModal.includes('not-modal-enter') && metadataModal.includes('not-modal-backdrop-enter'));
  assert.ok(sourcesModal.includes('not-modal-enter') && sourcesModal.includes('not-modal-backdrop-enter'));
  assert.ok(spectrumModal.includes('not-modal-enter') && spectrumModal.includes('not-modal-backdrop-enter'));
});
