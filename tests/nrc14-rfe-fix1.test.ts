import assert from 'node:assert/strict';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

test('RFE-FIX-01: Tauri FIX1 CSS bundle includes Tailwind v4 utilities and matches index.html', async () => {
  const distDir = path.resolve('qa/experiments/nrc14-tauri/dist');
  const html = await fs.readFile(path.join(distDir, 'index.html'), 'utf8');
  const cssMatch = html.match(/href="(\/assets\/[^"]+\.css)"/);
  assert.ok(cssMatch, 'dist/index.html must reference a bundled CSS file');

  const cssPath = path.join(distDir, cssMatch[1].replace(/^\//, ''));
  assert.ok(fsSync.existsSync(cssPath), `Missing referenced CSS file ${cssPath}`);
  const css = await fs.readFile(cssPath, 'utf8');

  assert.ok(css.length > 90_000, `Expected full Tailwind CSS (>90KB), got ${css.length} bytes`);
  for (const needle of ['backdrop-blur', '--glass-opacity', '--accent-primary', '.flex', '.grid', 'gap-']) {
    assert.ok(css.includes(needle), `Generated Tauri CSS missing "${needle}"`);
  }
});
