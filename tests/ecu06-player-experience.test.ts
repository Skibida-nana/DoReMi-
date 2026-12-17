import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

async function readSrc(relPath: string): Promise<string> {
  return fs.readFile(path.resolve(ROOT, relPath), 'utf8');
}

test('ECU-06.1: Latest-wins preloaded artwork crossfade & CrossfadeArtwork component preserve fallback and release stale layers', async () => {
  const [hookSrc, compSrc, cssSrc] = await Promise.all([
    readSrc('src/renderer/src/utils/use-preloaded-artwork.ts'),
    readSrc('src/renderer/src/components/CrossfadeArtwork.tsx'),
    readSrc('src/renderer/src/styles/motion-tokens.css'),
  ]);

  assert.ok(hookSrc.includes('latestReqIdRef.current'));
  assert.ok(hookSrc.includes('img.decoding = \'async\''));
  assert.ok(hookSrc.includes('previousUrl: null'));
  assert.ok(hookSrc.includes('reducedMotion'));
  assert.ok(compSrc.includes('not-artwork-enter'));
  assert.ok(compSrc.includes('fallbackSrc'));
  assert.ok(cssSrc.includes('.not-artwork-enter'));
  assert.ok(cssSrc.includes('.not-track-info-enter'));
  assert.ok(cssSrc.includes('.not-mini-player-enter'));
});

test('ECU-06.2: MiniPlayer and NowPlayingPage use CrossfadeArtwork and track metadata transitions without altering Focus Vinyl geometry', async () => {
  const [miniSrc, npSrc, lyricsSrc, turntableSrc] = await Promise.all([
    readSrc('src/renderer/src/components/MiniPlayer.tsx'),
    readSrc('src/renderer/src/pages/NowPlayingPage.tsx'),
    readSrc('src/renderer/src/components/NowPlayingLyricsPanel.tsx'),
    readSrc('src/renderer/src/components/VinylTurntable.tsx'),
  ]);

  assert.ok(miniSrc.includes('<CrossfadeArtwork'));
  assert.ok(miniSrc.includes('not-mini-player-enter'));
  assert.ok(miniSrc.includes('not-track-info-enter'));
  assert.ok(npSrc.includes('<CrossfadeArtwork'));
  assert.ok(npSrc.includes('not-track-info-enter'));
  assert.ok(lyricsSrc.includes('var(--not-dur-overlay)'));
  // Protected Focus Vinyl spin (1.8s) and geometry must remain untouched
  assert.ok(turntableSrc.includes('1.8s') || (await readSrc('src/renderer/src/styles/index.css')).includes('1.8s'));
});
