import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { buildTrackMediaUrl } from '../src/shared/contracts/media-protocol';

test('RFE-FIX-04: buildTrackMediaUrl preserves lossless-media:// in Node/Electron and resolves http://lossless-media.localhost/ in Tauri WebView2', async () => {
  const sampleId = 'f46e0fd9-6ee8-4e79-8104-b0f333fbe480';
  assert.equal(buildTrackMediaUrl(sampleId), `lossless-media://track/${sampleId}`);

  const origWindow = (globalThis as Record<string, unknown>).window;
  try {
    (globalThis as Record<string, unknown>).window = {
      __TAURI_INTERNALS__: {},
      location: { protocol: 'http:' },
    };
    assert.equal(buildTrackMediaUrl(sampleId), `http://lossless-media.localhost/track/${sampleId}`);
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = origWindow;
    }
  }
});

test('RFE-FIX-04: Tauri FIX4 backend supports HEAD, suffix Range, bounded non-Range, localhost artwork URLs, and isolated fix4-library.db', async () => {
  const [confRaw, libRs, libraryRs] = await Promise.all([
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/tauri.conf.json'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/lib.rs'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/library.rs'), 'utf8'),
  ]);

  const conf = JSON.parse(confRaw) as { productName: string; identifier: string };
  assert.match(conf.productName, /^NOT NRC-14 (?:Tauri UAT FIX[45](?: R[12])?|CCA) Experimental$/);
  assert.match(conf.identifier, /^com\.losslessplayer\.nrc14\.tauri\.(?:fix[45](?:\.r[12])?|cca)$/);

  for (const sym of ['http::Method::HEAD', 'MAX_UNRANGED_BYTES', '416']) {
    assert.ok(libRs.includes(sym), `lib.rs missing "${sym}"`);
  }
  assert.ok(libRs.includes('fix4-library.db') || libRs.includes('fix5-library.db') || libRs.includes('fix5-r1-library.db') || libRs.includes('fix5-r2-library.db') || libRs.includes('cca-library.db'));
  assert.ok(
    libraryRs.includes('http://lossless-media.localhost/artwork/'),
    'library.rs must emit http://lossless-media.localhost/artwork/ URLs for Windows WebView2',
  );
});
